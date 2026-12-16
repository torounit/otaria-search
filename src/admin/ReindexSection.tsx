import apiFetch from '@wordpress/api-fetch';
import { Button, Notice } from '@wordpress/components';
import { useState } from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';
import { AlertDialog, Stack, Text } from '@wordpress/ui';
import { Section } from './Section';
import { unwrapAbilityResponse } from './ability';
import type { ReindexResponse } from './types';

interface Props {
	isSupported: boolean;
	installed: boolean;
	dimChanged: boolean;
	curDims: number | null;
	tableDims: number | null;
	// Whether a Reindex is already running.
	isRunning: boolean;
	onReindexed: ( rebuilt: boolean ) => void;
}

function errorMessage( err: unknown ): string {
	return (
		( err as { message?: string } )?.message ??
		__( 'Unknown error.', 'otaria-search' )
	);
}

export function ReindexSection( {
	isSupported,
	installed,
	dimChanged,
	curDims,
	tableDims,
	isRunning,
	onReindexed,
}: Props ) {
	const [ isSubmitting, setIsSubmitting ] = useState( false );
	const [ error, setError ] = useState< string | null >( null );

	if ( ! isSupported ) {
		return null;
	}

	async function reindex( input: {
		force?: boolean;
		confirm_rebuild?: boolean;
	} ) {
		const result = await apiFetch( {
			path: '/wp-abilities/v1/abilities/otaria-search/reindex/run',
			method: 'POST',
			data: { input },
		} );
		onReindexed(
			unwrapAbilityResponse< ReindexResponse >( result )?.rebuilt ?? false
		);
	}

	// For the dialogs: keep them open and show the error there.
	async function confirm( input: Parameters< typeof reindex >[ 0 ] ) {
		try {
			await reindex( input );
		} catch ( err ) {
			return { close: false, error: errorMessage( err ) };
		}
	}

	async function reindexChanged() {
		setIsSubmitting( true );
		setError( null );
		try {
			await reindex( {} );
		} catch ( err ) {
			setError( errorMessage( err ) );
		} finally {
			setIsSubmitting( false );
		}
	}

	if ( dimChanged ) {
		return (
			<Section title={ __( 'Reindex', 'otaria-search' ) }>
				<Notice status="warning" isDismissible={ false }>
					{ sprintf(
						/* translators: 1: Dimensions of the selected model, 2: Dimensions of the table. */
						__(
							'The selected model returns %1$d-dimensional vectors but the table holds %2$d. Reindexing recreates the table and deletes all existing vectors.',
							'otaria-search'
						),
						curDims ?? 0,
						tableDims ?? 0
					) }
				</Notice>
				<AlertDialog.Root
					onConfirm={ () => confirm( { confirm_rebuild: true } ) }
				>
					<Stack direction="row" gap="sm">
						<AlertDialog.Trigger
							render={
								<Button
									__next40pxDefaultSize
									variant="secondary"
									isDestructive
								/>
							}
						>
							{ __(
								'Recreate table and reindex',
								'otaria-search'
							) }
						</AlertDialog.Trigger>
					</Stack>
					<AlertDialog.Popup
						intent="irreversible"
						title={ __(
							'Delete all vectors and recreate the table?',
							'otaria-search'
						) }
						description={ __(
							'All existing vectors are deleted and every post is embedded again with the selected model. Until a post is embedded again, only hybrid search can find it. This cannot be undone.',
							'otaria-search'
						) }
						confirmButtonText={ __(
							'Delete vectors and reindex',
							'otaria-search'
						) }
					/>
				</AlertDialog.Root>
			</Section>
		);
	}

	return (
		<Section title={ __( 'Reindex', 'otaria-search' ) }>
			{ error && (
				<Notice status="error" onRemove={ () => setError( null ) }>
					{ error }
				</Notice>
			) }
			<Text render={ <p /> }>
				{ installed
					? __(
							'Reindex all posts embeds the posts that are new or changed since they were indexed, including after a change of model or document prefix. Force reindex embeds every post again.',
							'otaria-search'
						)
					: __(
							'The embeddings table will be created and a full reindex will be scheduled.',
							'otaria-search'
						) }
			</Text>
			{ isRunning && (
				<Text render={ <p /> }>
					{ __(
						'A Reindex is running. Starting another one restarts it.',
						'otaria-search'
					) }
				</Text>
			) }
			<Stack direction="row" gap="sm" wrap="wrap">
				<Button
					__next40pxDefaultSize
					variant="primary"
					onClick={ () => void reindexChanged() }
					isBusy={ isSubmitting }
					disabled={ isSubmitting }
					accessibleWhenDisabled
				>
					{ __( 'Reindex all posts', 'otaria-search' ) }
				</Button>
				{ installed && (
					<AlertDialog.Root
						onConfirm={ () => confirm( { force: true } ) }
					>
						<AlertDialog.Trigger
							render={
								<Button
									__next40pxDefaultSize
									variant="secondary"
									disabled={ isSubmitting }
									accessibleWhenDisabled
								/>
							}
						>
							{ __( 'Force reindex…', 'otaria-search' ) }
						</AlertDialog.Trigger>
						<AlertDialog.Popup
							title={ __(
								'Embed every post again?',
								'otaria-search'
							) }
							description={ __(
								'Every post is sent to the embedding provider again, including posts that have not changed. This can take a while and may incur provider costs.',
								'otaria-search'
							) }
							confirmButtonText={ __(
								'Force reindex',
								'otaria-search'
							) }
						/>
					</AlertDialog.Root>
				) }
			</Stack>
		</Section>
	);
}
