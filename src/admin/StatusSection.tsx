import { __, sprintf } from '@wordpress/i18n';
import { Progress as ProgressBar, Stack } from '@wordpress/ui';
import { Section } from './Section';
import type { Progress, StatusResponse } from './types';

interface Props {
	isSupported: StatusResponse[ 'is_supported' ];
	installed: StatusResponse[ 'installed' ];
	indexed: StatusResponse[ 'indexed' ];
	tableDims: StatusResponse[ 'table_dims' ];
	progress: Progress | null;
}

export function StatusSection( {
	isSupported,
	installed,
	indexed,
	tableDims,
	progress,
}: Props ) {
	return (
		<Section title={ __( 'Status', 'otaria-search' ) }>
			<table
				className="widefat striped"
				// Fixed columns, so the progress bar does not resize them.
				style={ { tableLayout: 'fixed' } }
			>
				<tbody>
					<tr>
						<td>
							{ __( 'MariaDB VECTOR support', 'otaria-search' ) }
						</td>
						<td>
							{ isSupported ? (
								<span style={ { color: 'green' } }>
									{ '✓ ' }
									{ __( 'Available', 'otaria-search' ) }
								</span>
							) : (
								<span style={ { color: 'red' } }>
									{ '✗ ' }
									{ __(
										'Not available (MariaDB 11.7+ required)',
										'otaria-search'
									) }
								</span>
							) }
						</td>
					</tr>
					<tr>
						<td>{ __( 'Indexed posts', 'otaria-search' ) }</td>
						<td>{ installed ? indexed : '—' }</td>
					</tr>
					<tr>
						<td>{ __( 'Table dimensions', 'otaria-search' ) }</td>
						<td>{ tableDims ?? '—' }</td>
					</tr>
					<tr>
						<td>{ __( 'Backfill status', 'otaria-search' ) }</td>
						<td>
							{ progress ? (
								<BackfillProgress progress={ progress } />
							) : (
								__( 'Idle', 'otaria-search' )
							) }
						</td>
					</tr>
				</tbody>
			</table>
		</Section>
	);
}

/**
 * Progress bar of a running Reindex. The total is counted by the first
 * batch, so until then the bar is indeterminate.
 *
 * @param props          Component props.
 * @param props.progress Posts done and the total.
 */
function BackfillProgress( { progress }: { progress: Progress } ) {
	const isCounting = progress.total === 0;
	const text = isCounting
		? __( 'Starting…', 'otaria-search' )
		: sprintf(
				/* translators: 1: Posts processed, 2: Posts to process. */
				__( '%1$d / %2$d posts', 'otaria-search' ),
				progress.done,
				progress.total
			);

	return (
		<ProgressBar.Root
			value={ isCounting ? null : progress.done }
			max={ Math.max( progress.total, 1 ) }
			getAriaValueText={ () => text }
			style={ { width: '100%' } }
		>
			<Stack justify="space-between" gap="sm">
				<ProgressBar.Label>
					{ __( 'Reindexing', 'otaria-search' ) }
				</ProgressBar.Label>
				<ProgressBar.Value>{ () => text }</ProgressBar.Value>
			</Stack>
			<ProgressBar.Track>
				<ProgressBar.Indicator />
			</ProgressBar.Track>
		</ProgressBar.Root>
	);
}
