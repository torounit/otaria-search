<?php
/**
 * Search hook — replaces the default WP search with vector similarity.
 *
 * @package Otaria_Search
 */

declare(strict_types=1);

namespace Otaria_Search;

/**
 * Hooks into pre_get_posts to rewrite the main search query with vector similarity.
 *
 * Only fires when:
 * - is_main_query() is true, AND
 * - is_search() is true, AND
 * - the 's' parameter is non-empty.
 *
 * On embedding failure the query falls through to default WP search.
 * Vector results are filtered by cosine distance and by distance behind the
 * best match, both from the saved settings (Settings::get_thresholds()), then
 * fused with WordPress's LIKE search results via Reciprocal Rank Fusion
 * unless hybrid search is turned off (Settings::is_hybrid()).
 */
class Search {

	/**
	 * Query var that marks a query rewritten to post__in.
	 *
	 * @since 0.2.0
	 */
	const QUERY_VAR = 'otaria_search';

	/**
	 * Query var that marks the plugin's own LIKE search, fused in hybrid mode,
	 * as one that also matches term names.
	 *
	 * @since 0.6.0
	 */
	const LIKE_QUERY_VAR = 'otaria_search_like';

	/**
	 * Safety cap on the posts returned by the vector search.
	 *
	 * Also the basis for the inner LIMIT, so the VECTOR INDEX is used, and
	 * the limit of the LIKE search fused in hybrid mode.
	 *
	 * @since 0.3.0
	 */
	const MAX_RESULTS = 200;

	/**
	 * Reciprocal Rank Fusion constant. Higher values flatten the weight of top ranks.
	 *
	 * @since 0.3.0
	 */
	const RRF_K = 60;

	/**
	 * Constructor.
	 *
	 * @param Repository $repository Embeddings table wrapper.
	 */
	public function __construct(
		private Repository $repository,
	) {}

	/**
	 * Attach the query hooks.
	 *
	 * @return void
	 */
	public function register_hooks(): void {
		add_action( 'pre_get_posts', array( $this, 'rewrite_search_query' ) );
		add_filter( 'posts_search', array( $this, 'match_term_names' ), 10, 2 );
		add_filter( 'posts_search', array( $this, 'remove_like_clause' ), 99, 2 );
	}

	/**
	 * Rewrite a search WP_Query to use vector similarity results.
	 *
	 * @param \WP_Query $query The query object, modified in place.
	 * @return void
	 */
	public function rewrite_search_query( \WP_Query $query ): void {
		if ( ! $query->is_main_query() || ! $query->is_search() ) {
			return;
		}

		$search_term = $this->get_search_term( $query );
		if ( '' === $search_term ) {
			return;
		}

		$post_types = $this->get_post_types( $query );
		$result     = otaria_search_embedding( Settings::get_prefixes()['query_prefix'] . $search_term )->generate_embeddings();

		if ( is_wp_error( $result ) || empty( $result[0] ) ) {
			return;
		}

		$thresholds = Settings::get_thresholds();
		$ids        = $this->repository->search_similar( $result[0]->getValues(), $post_types, $thresholds['max_distance'], self::MAX_RESULTS, $thresholds['max_relative_distance'] );

		if ( Settings::is_hybrid() ) {
			$ids = Rank_Fusion::fuse( array( $ids, self::search_like( $search_term, $post_types, self::MAX_RESULTS, Settings::matches_term_names() ) ), self::RRF_K );
		}

		if ( empty( $ids ) ) {
			// Match nothing rather than fall through to the LIKE search.
			$ids = array( 0 );
		}

		$query->set( 'post__in', $ids );
		$query->set( 'orderby', 'post__in' );
		$query->set( self::QUERY_VAR, true );

		// Core adds this to the search clause, which remove_like_clause() drops.
		if ( ! is_user_logged_in() ) {
			$query->set( 'has_password', false );
		}
	}

	/**
	 * The main query's search term, normalized the way core's WP_Query::parse_search() does.
	 *
	 * The 's' query var is slashed (wp_magic_quotes()), and from a /search/
	 * permalink still percent-encoded: core urlencodes rewrite matches and
	 * decodes them again only in parse_search(), after pre_get_posts.
	 *
	 * @since 0.5.3
	 *
	 * @param \WP_Query $query The main query.
	 * @return string The search term as the visitor typed it.
	 */
	private function get_search_term( \WP_Query $query ): string {
		$search_term = $query->get( 's' );
		if ( ! is_string( $search_term ) ) {
			return '';
		}

		$search_term = stripslashes( $search_term );
		// phpcs:ignore WordPress.Security.NonceVerification.Recommended -- Read only to mirror core's check.
		if ( empty( $_GET['s'] ) ) {
			$search_term = urldecode( $search_term );
		}

		return str_replace( array( "\r", "\n" ), '', $search_term );
	}

	/**
	 * Drop the LIKE search clause from queries rewritten to post__in.
	 *
	 * Scoped by query var rather than added and removed around the query:
	 * fields=ids queries return before the_posts, so a one-shot filter would
	 * leak into later searches.
	 *
	 * @since 0.2.0
	 *
	 * @param string    $search Search SQL for the WHERE clause.
	 * @param \WP_Query $query  The query.
	 * @return string Empty for rewritten queries; otherwise unchanged.
	 */
	public function remove_like_clause( string $search, \WP_Query $query ): string {
		return $query->get( self::QUERY_VAR ) ? '' : $search;
	}

	/**
	 * Let each search word of the plugin's LIKE search also match a term name,
	 * when that search asks for it.
	 *
	 * Core's clause is kept and extended, so its exclusion words, search
	 * columns and password check stay as they are. Per word, the term name
	 * match is added as an alternative to core's post_title condition; if core
	 * ever words that condition differently, term names simply stop matching.
	 *
	 * @since 0.6.0
	 *
	 * @param string    $search Search SQL for the WHERE clause.
	 * @param \WP_Query $query  The query.
	 * @return string Search SQL that also matches term names.
	 */
	public function match_term_names( string $search, \WP_Query $query ): string {
		global $wpdb;

		if ( '' === $search || ! $query->get( self::LIKE_QUERY_VAR ) ) {
			return $search;
		}

		$taxonomies = $this->get_taxonomies( (array) $query->get( 'post_type' ) );
		if ( empty( $taxonomies ) ) {
			return $search;
		}

		foreach ( array_unique( (array) $query->get( 'search_terms' ) ) as $word ) {
			// Resolved here rather than joined in SQL: usually no term matches,
			// and the clause stays as core wrote it.
			$tt_ids = get_terms(
				array(
					'taxonomy'   => $taxonomies,
					'name__like' => $word,
					'fields'     => 'tt_ids',
					'hide_empty' => true,
				)
			);
			if ( is_wp_error( $tt_ids ) || empty( $tt_ids ) ) {
				continue;
			}

			$title_match = $wpdb->prepare( "({$wpdb->posts}.post_title LIKE %s)", '%' . $wpdb->esc_like( $word ) . '%' );
			$term_match  = sprintf(
				"(EXISTS (SELECT 1 FROM {$wpdb->term_relationships} WHERE object_id = {$wpdb->posts}.ID AND term_taxonomy_id IN (%s)))",
				implode( ',', array_map( 'intval', $tt_ids ) )
			);

			$search = str_replace( $title_match, "{$title_match} OR {$term_match}", $search );
		}

		return $search;
	}

	/**
	 * Taxonomies whose term names are searched.
	 *
	 * Public taxonomies with an admin UI: their terms are named by the site's
	 * authors. That leaves out post formats, whose names are internal slugs.
	 *
	 * @since 0.6.0
	 *
	 * @param string[] $post_types Post types being searched.
	 * @return string[] Taxonomy names.
	 */
	private function get_taxonomies( array $post_types ): array {
		$taxonomies = array_filter(
			get_object_taxonomies( $post_types, 'objects' ),
			static fn( \WP_Taxonomy $taxonomy ): bool => $taxonomy->public && $taxonomy->show_ui
		);

		return array_keys( $taxonomies );
	}

	/**
	 * Run WordPress's default LIKE search.
	 *
	 * This is not the main query, so it does not re-enter rewrite_search_query().
	 * WP_Query unslashes 's', so the term goes in slashed. The search preview
	 * calls it too, to fuse the same LIKE ranking.
	 *
	 * @since 0.2.0
	 * @since 0.6.0 Public and static, for the search preview. Takes $match_term_names.
	 *
	 * @param string   $search_term      Search term, unslashed.
	 * @param string[] $post_types       Post types to include.
	 * @param int      $limit            Maximum number of results.
	 * @param bool     $match_term_names Whether a search word may also match the name of a post's term.
	 * @return int[] Post IDs ordered by WordPress's search relevance.
	 */
	public static function search_like( string $search_term, array $post_types, int $limit, bool $match_term_names ): array {
		$like_query = new \WP_Query(
			array(
				's'                  => wp_slash( $search_term ),
				'post_type'          => $post_types,
				'posts_per_page'     => $limit,
				'fields'             => 'ids',
				'orderby'            => 'relevance',
				'no_found_rows'      => true,
				self::LIKE_QUERY_VAR => $match_term_names,
			)
		);

		return array_map(
			static fn( $post ): int => $post instanceof \WP_Post ? $post->ID : (int) $post,
			$like_query->posts
		);
	}

	/**
	 * Determine the post types to search.
	 *
	 * Uses the query's post_type parameter when set; otherwise falls back to
	 * the post types set on the admin page (Settings::get_post_types()).
	 *
	 * @param \WP_Query $query The query.
	 * @return string[] Post type slugs.
	 */
	private function get_post_types( \WP_Query $query ): array {
		$from_query = $query->get( 'post_type' );

		if ( ! empty( $from_query ) && 'any' !== $from_query ) {
			return (array) $from_query;
		}

		return Settings::get_post_types();
	}
}
