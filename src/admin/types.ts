export interface Progress {
	done: number;
	total: number;
}

export interface Settings {
	provider: string;
	model: string;
	dimensions: number | null;
}

export interface AvailableModel {
	provider: string;
	provider_label: string;
	model: string;
	label: string;
}

export interface StatusResponse {
	is_supported: boolean;
	installed: boolean;
	indexed: number;
	table_dims: number | null;
	progress: Progress | null;
	settings: Settings;
	available_models: AvailableModel[];
	dim_changed: boolean;
	thresholds: Thresholds;
	default_thresholds: Thresholds;
	hybrid: boolean;
	match_term_names: boolean;
	post_types: string[];
	available_post_types: AvailablePostType[];
	prefixes: Prefixes;
	exclude_password_protected: boolean;
}

export interface Prefixes {
	query_prefix: string;
	document_prefix: string;
}

export interface AvailablePostType {
	name: string;
	label: string;
}

export interface Thresholds {
	max_distance: number;
	max_relative_distance: number;
}

export interface SearchSettings extends Thresholds {
	hybrid: boolean;
	// Whether hybrid search also matches the names of a post's terms.
	match_term_names: boolean;
}

// Response of the update-settings ability: the settings now in effect.
export interface UpdateSettingsResponse extends SearchSettings, Prefixes {
	post_types: string[];
	exclude_password_protected: boolean;
	added_post_types: string[];
	reindex_required: boolean;
}

export interface PreviewResult {
	post_id: number;
	title: string;
	// Null for a post that only the LIKE search found, far from the query.
	distance: number | null;
	// Whether the post is in the search results.
	included: boolean;
	// Whether hybrid search's LIKE search found the post, by its text or a term name.
	lexical: boolean;
}

export interface PreviewResponse {
	results: PreviewResult[];
}

// Response of the get-progress ability.
export interface ProgressResponse {
	progress: Progress | null;
	indexed: number;
}

export interface ReindexResponse {
	rebuilt: boolean;
}
