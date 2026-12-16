import apiFetch from '@wordpress/api-fetch';
import {
	Button,
	Notice,
	Spinner,
	TextControl,
	ToggleControl,
} from '@wordpress/components';
import { useEffect, useRef, useState } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import { Stack, Text } from '@wordpress/ui';
import { addQueryArgs } from '@wordpress/url';
import { Section } from './Section';
import { unwrapAbilityResponse } from './ability';
import type {
	PreviewResponse,
	PreviewResult,
	SearchSettings,
	Thresholds,
	UpdateSettingsResponse,
} from './types';

interface Props {
	settings: SearchSettings;
	defaults: Thresholds;
	onSaved: () => void;
}

// Wait for typing to pause before embedding the query.
const PREVIEW_DELAY_MS = 500;

function errorMessage( err: unknown ): string {
	return (
		( err as { message?: string } )?.message ??
		__( 'Unknown error.', 'otaria-search' )
	);
}

export function SearchSection( { settings, defaults, onSaved }: Props ) {
	const [ hybrid, setHybrid ] = useState( settings.hybrid );
	const [ matchTermNames, setMatchTermNames ] = useState(
		settings.match_term_names
	);
	// Inputs are kept as strings so a half-typed value is not rewritten.
	const [ maxDistance, setMaxDistance ] = useState(
		String( settings.max_distance )
	);
	const [ maxRelative, setMaxRelative ] = useState(
		String( settings.max_relative_distance )
	);
	const [ isSaving, setIsSaving ] = useState( false );
	const [ error, setError ] = useState< string | null >( null );

	const [ query, setQuery ] = useState( '' );
	const [ isPreviewing, setIsPreviewing ] = useState( false );
	const [ previewError, setPreviewError ] = useState< string | null >( null );
	const [ results, setResults ] = useState< PreviewResult[] | null >( null );
	// The hybrid value the shown results came from, which lags the toggle.
	const [ resultsHybrid, setResultsHybrid ] = useState( hybrid );
	const latestPreview = useRef( 0 );

	const values = {
		max_distance: Number( maxDistance ),
		max_relative_distance: Number( maxRelative ),
	};
	const isValid = [ maxDistance, maxRelative ].every(
		( v ) => v !== '' && Number( v ) >= 0 && Number( v ) <= 2
	);

	async function save( input: Record< string, number | boolean | null > ) {
		setIsSaving( true );
		setError( null );
		try {
			const raw = await apiFetch( {
				path: '/wp-abilities/v1/abilities/otaria-search/update-settings/run',
				method: 'POST',
				data: { input },
			} );
			const saved =
				unwrapAbilityResponse< UpdateSettingsResponse >( raw );
			setHybrid( saved.hybrid );
			setMatchTermNames( saved.match_term_names );
			setMaxDistance( String( saved.max_distance ) );
			setMaxRelative( String( saved.max_relative_distance ) );
			onSaved();
		} catch ( err ) {
			setError( errorMessage( err ) );
		} finally {
			setIsSaving( false );
		}
	}

	// Preview the unsaved values whenever they change, once typing pauses.
	// A response for values that have changed since is dropped.
	useEffect( () => {
		const request = ++latestPreview.current;
		if ( query.trim() === '' || ! isValid ) {
			setIsPreviewing( false );
			return;
		}

		setIsPreviewing( true );
		const timer = setTimeout( async () => {
			try {
				// preview-search is read-only, so the Abilities API requires GET.
				const raw = await apiFetch( {
					path: addQueryArgs(
						'/wp-abilities/v1/abilities/otaria-search/preview-search/run',
						{
							input: {
								query,
								max_distance: Number( maxDistance ),
								max_relative_distance: Number( maxRelative ),
								hybrid,
								match_term_names: matchTermNames,
							},
						}
					),
				} );
				if ( request !== latestPreview.current ) {
					return;
				}
				setResults(
					unwrapAbilityResponse< PreviewResponse >( raw ).results ??
						[]
				);
				setResultsHybrid( hybrid );
				setPreviewError( null );
			} catch ( err ) {
				if ( request === latestPreview.current ) {
					setPreviewError( errorMessage( err ) );
				}
			} finally {
				if ( request === latestPreview.current ) {
					setIsPreviewing( false );
				}
			}
		}, PREVIEW_DELAY_MS );

		return () => clearTimeout( timer );
	}, [ query, maxDistance, maxRelative, hybrid, matchTermNames, isValid ] );

	return (
		<Section title={ __( 'Search', 'otaria-search' ) }>
			{ error && (
				<Notice status="error" onRemove={ () => setError( null ) }>
					{ error }
				</Notice>
			) }

			<ToggleControl
				label={ __( 'Hybrid search', 'otaria-search' ) }
				help={ __(
					"Also include posts that WordPress's standard search finds (posts containing the search term), ranked together with the vector results. Catches exact terms such as product codes and names.",
					'otaria-search'
				) }
				checked={ hybrid }
				onChange={ setHybrid }
			/>
			<ToggleControl
				label={ __( 'Match category and tag names', 'otaria-search' ) }
				help={
					hybrid
						? __(
								'Hybrid search also finds posts by the names of their categories, tags and other public taxonomy terms, even when the word is not in the post itself. Off by default.',
								'otaria-search'
							)
						: __(
								'Applies to hybrid search only, which is turned off.',
								'otaria-search'
							)
				}
				checked={ matchTermNames }
				onChange={ setMatchTermNames }
				disabled={ ! hybrid }
			/>

			<Text variant="heading-md" render={ <h3 /> }>
				{ __( 'Thresholds', 'otaria-search' ) }
			</Text>
			<Text render={ <p /> }>
				{ hybrid
					? __(
							'Suitable values depend on the embedding model; they are reset to the defaults when the model changes. Use the preview to check them. The thresholds apply to the vector results; posts that contain the search term are still added by hybrid search.',
							'otaria-search'
						)
					: __(
							'Suitable values depend on the embedding model; they are reset to the defaults when the model changes. Use the preview to check them.',
							'otaria-search'
						) }
			</Text>

			<TextControl
				type="number"
				min={ 0 }
				max={ 2 }
				step={ 0.01 }
				label={ __( 'Maximum distance', 'otaria-search' ) }
				help={ `${ __(
					'Posts farther than this cosine distance from the query are excluded (0 = identical, 2 = opposite). Default:',
					'otaria-search'
				) } ${ defaults.max_distance }` }
				value={ maxDistance }
				onChange={ setMaxDistance }
			/>
			<TextControl
				type="number"
				min={ 0 }
				max={ 2 }
				step={ 0.01 }
				label={ __(
					'Maximum distance behind the best match',
					'otaria-search'
				) }
				help={ `${ __(
					'Posts more than this behind the closest post are excluded. 2 disables it. Default:',
					'otaria-search'
				) } ${ defaults.max_relative_distance }` }
				value={ maxRelative }
				onChange={ setMaxRelative }
			/>
			<Stack direction="row" gap="sm" wrap="wrap">
				<Button
					__next40pxDefaultSize
					variant="primary"
					onClick={ () =>
						void save( {
							...values,
							hybrid,
							match_term_names: matchTermNames,
						} )
					}
					isBusy={ isSaving }
					disabled={ isSaving || ! isValid }
					accessibleWhenDisabled
				>
					{ __( 'Save', 'otaria-search' ) }
				</Button>
				<Button
					__next40pxDefaultSize
					variant="secondary"
					onClick={ () =>
						void save( {
							max_distance: null,
							max_relative_distance: null,
						} )
					}
					disabled={ isSaving }
					accessibleWhenDisabled
				>
					{ __( 'Reset thresholds to defaults', 'otaria-search' ) }
				</Button>
			</Stack>

			<Text variant="heading-md" render={ <h3 /> }>
				{ __( 'Preview', 'otaria-search' ) }
			</Text>
			<TextControl
				label={ __( 'Search query', 'otaria-search' ) }
				help={ __(
					'Lists the posts a search returns with the settings above, updated as you change them, before saving.',
					'otaria-search'
				) }
				value={ query }
				onChange={ setQuery }
			/>

			{ previewError && (
				<Notice
					status="error"
					onRemove={ () => setPreviewError( null ) }
				>
					{ previewError }
				</Notice>
			) }
			{ isPreviewing && <Spinner /> }
			{ ! isPreviewing && results && results.length === 0 && (
				<Text render={ <p /> }>
					{ __( 'No indexed posts.', 'otaria-search' ) }
				</Text>
			) }
			{ results && results.length > 0 && (
				<PreviewTable results={ results } hybrid={ resultsHybrid } />
			) }
		</Section>
	);
}

/**
 * Preview results: the posts the search returns, in its order, then the
 * nearest posts it leaves out, dimmed.
 *
 * @param props         Component props.
 * @param props.results Preview results.
 * @param props.hybrid  Whether the results came from a hybrid search.
 */
function PreviewTable( {
	results,
	hybrid,
}: {
	results: PreviewResult[];
	hybrid: boolean;
} ) {
	return (
		<table className="widefat striped">
			<thead>
				<tr>
					<th>{ __( 'Rank', 'otaria-search' ) }</th>
					<th>{ __( 'Post', 'otaria-search' ) }</th>
					<th>{ __( 'Distance', 'otaria-search' ) }</th>
					{ hybrid && (
						<th>{ __( 'Keyword match', 'otaria-search' ) }</th>
					) }
				</tr>
			</thead>
			<tbody>
				{ results.map( ( result, index ) => (
					<tr
						key={ result.post_id }
						style={
							result.included ? undefined : { opacity: 0.55 }
						}
					>
						<td>
							{ result.included
								? index + 1
								: __( 'Not in results', 'otaria-search' ) }
						</td>
						<td>{ result.title }</td>
						<td>
							{ result.distance === null
								? '—'
								: result.distance.toFixed( 3 ) }
						</td>
						{ hybrid && (
							<td>
								{ result.lexical
									? __( 'Yes', 'otaria-search' )
									: __( 'No', 'otaria-search' ) }
							</td>
						) }
					</tr>
				) ) }
			</tbody>
		</table>
	);
}
