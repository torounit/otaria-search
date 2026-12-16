import apiFetch from '@wordpress/api-fetch';
import { Button, Notice } from '@wordpress/components';
import { useState } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import { SearchableSelectControl, Stack, Text } from '@wordpress/ui';
import { Section } from './Section';
import { unwrapAbilityResponse } from './ability';
import type { AvailableModel, Settings } from './types';

// The item shape SearchableSelectControl takes. `value` is "provider:model",
// the form `selected` is kept in, and `description` is the model id.
interface ModelItem {
	value: string;
	label: string;
	description?: string;
}

interface ModelGroup {
	provider: string;
	label: string;
	items: ModelItem[];
}

/**
 * Group the models by provider, in the order the catalog lists them.
 *
 * @param models Available models.
 * @return One group per provider.
 */
function groupByProvider( models: AvailableModel[] ): ModelGroup[] {
	const groups = new Map< string, ModelGroup >();
	for ( const m of models ) {
		let group = groups.get( m.provider );
		if ( ! group ) {
			group = {
				provider: m.provider,
				label: m.provider_label,
				items: [],
			};
			groups.set( m.provider, group );
		}
		group.items.push( {
			value: `${ m.provider }:${ m.model }`,
			label: m.label,
			description: m.model,
		} );
	}
	return [ ...groups.values() ];
}

interface Props {
	availableModels: AvailableModel[];
	currentProvider: string;
	currentModel: string;
	currentDims: number | null;
	// Dimensions of the existing embeddings table, or null when not installed.
	tableDims: number | null;
	onSaved: ( dims: number, needRebuild: boolean ) => void;
}

export function ModelSelector( {
	availableModels,
	currentProvider,
	currentModel,
	currentDims,
	tableDims,
	onSaved,
}: Props ) {
	const currentValue =
		currentProvider && currentModel
			? `${ currentProvider }:${ currentModel }`
			: '';

	const [ selected, setSelected ] = useState( currentValue );
	const [ isSaving, setIsSaving ] = useState( false );
	const [ error, setError ] = useState< string | null >( null );

	const title = __( 'Embedding Model', 'otaria-search' );

	if ( availableModels.length === 0 ) {
		return (
			<Section title={ title }>
				<Text render={ <p /> }>
					{ __(
						'No embedding models available. Configure an embedding-capable AI provider in Settings › Connectors.',
						'otaria-search'
					) }
				</Text>
			</Section>
		);
	}

	const groups = groupByProvider( availableModels );
	const providerLabels = new Map(
		groups.flatMap( ( group ) =>
			group.items.map( ( item ) => [ item.value, group.label ] as const )
		)
	);
	const selectedItem = groups
		.flatMap( ( group ) => group.items )
		.find( ( item ) => item.value === selected );

	// Match the query against the model name, its id and its provider.
	function matchesModel( item: ModelItem, query: string ): boolean {
		const needle = query.trim().toLowerCase();
		return (
			needle === '' ||
			[
				item.label,
				item.description ?? '',
				providerLabels.get( item.value ) ?? '',
			].some( ( text ) => text.toLowerCase().includes( needle ) )
		);
	}

	async function handleSave() {
		const colon = selected.indexOf( ':' );
		if ( colon < 0 ) {
			return;
		}

		setIsSaving( true );
		setError( null );

		try {
			// The ability probes the model to detect its dimensions and saves
			// provider, model and dimensions together.
			const raw = await apiFetch( {
				path: '/wp-abilities/v1/abilities/otaria-search/select-model/run',
				method: 'POST',
				data: {
					input: {
						provider: selected.slice( 0, colon ),
						model: selected.slice( colon + 1 ),
					},
				},
			} );
			const dims =
				unwrapAbilityResponse< Settings >( raw ).dimensions ?? 0;

			// A rebuild is needed only when an existing table has other
			// dimensions; a missing table is created at the saved dimensions.
			onSaved( dims, tableDims !== null && dims !== tableDims );
		} catch ( err ) {
			const message =
				( err as { message?: string } )?.message ??
				__( 'Unknown error.', 'otaria-search' );
			setError( message );
		} finally {
			setIsSaving( false );
		}
	}

	return (
		<Section title={ title }>
			{ error && (
				<Notice status="error" onRemove={ () => setError( null ) }>
					{ error }
				</Notice>
			) }
			<SearchableSelectControl
				label={ __( 'Model', 'otaria-search' ) }
				placeholder={ __( 'Select a model', 'otaria-search' ) }
				searchPlaceholder={ __( 'Search models', 'otaria-search' ) }
				items={ groups }
				value={ selectedItem ?? null }
				onValueChange={ ( item ) => {
					if ( item ) {
						setSelected( item.value );
					}
				} }
				itemToStringLabel={ ( item ) =>
					item
						? `${ providerLabels.get( item.value ) }: ${
								item.label
							} (${ item.description })`
						: ''
				}
				filter={ matchesModel }
				popupWidth="content"
				description={
					currentDims
						? `${ __(
								'Current embedding dimensions:',
								'otaria-search'
							) } ${ currentDims }. ${ __(
								'Saving sends a short probe request to the model to detect its dimensions.',
								'otaria-search'
							) }`
						: __(
								'Saving sends a short probe request to the model to detect its dimensions.',
								'otaria-search'
							)
				}
			>
				{ ( group: ModelGroup ) => (
					<SearchableSelectControl.Group
						key={ group.provider }
						items={ group.items }
					>
						<SearchableSelectControl.GroupLabel>
							{ group.label }
						</SearchableSelectControl.GroupLabel>
						<SearchableSelectControl.Collection>
							{ ( item: ModelItem ) => (
								<SearchableSelectControl.Item
									key={ item.value }
									value={ item }
								>
									<SearchableSelectControl.ItemLabel>
										{ item.label }
									</SearchableSelectControl.ItemLabel>
									<SearchableSelectControl.ItemDescription>
										{ item.description }
									</SearchableSelectControl.ItemDescription>
								</SearchableSelectControl.Item>
							) }
						</SearchableSelectControl.Collection>
					</SearchableSelectControl.Group>
				) }
			</SearchableSelectControl>
			<Stack direction="row" gap="sm">
				<Button
					__next40pxDefaultSize
					variant="primary"
					onClick={ () => void handleSave() }
					isBusy={ isSaving }
					disabled={ isSaving || selected === '' }
					accessibleWhenDisabled
				>
					{ __( 'Save model', 'otaria-search' ) }
				</Button>
			</Stack>
		</Section>
	);
}
