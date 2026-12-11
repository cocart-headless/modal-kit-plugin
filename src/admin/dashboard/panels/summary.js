/**
 * The summary tiles across the top.
 */
import { __ } from '@wordpress/i18n';

import { PanelError, PanelUpdating, Skeleton } from '../../components/loading';

/**
 * One tile's note: text, { text, trend } for a change, or { text, tone:
 * 'alert' } for something to notice.
 *
 * @param {Object}        props      Props.
 * @param {Object|string} props.note Note.
 * @return {Element|null} Note.
 */
function Note( { note } ) {
	if ( ! note ) {
		return <span className="modal-kit-tile__note">&nbsp;</span>;
	}

	if ( typeof note === 'string' ) {
		return <span className="modal-kit-tile__note">{ note }</span>;
	}

	if ( note.tone ) {
		return (
			<span className={ `modal-kit-tile__note is-${ note.tone }` }>
				{ note.text }
			</span>
		);
	}

	return (
		<span className={ `modal-kit-tile__note is-${ note.trend }` }>
			<span aria-hidden="true">
				{ note.trend === 'up' ? '▲ ' : '▼ ' }
			</span>
			<span className="screen-reader-text">
				{ note.trend === 'up'
					? __( 'Up', 'modal-kit' )
					: __( 'Down', 'modal-kit' ) }{ ' ' }
			</span>
			{ note.text }
		</span>
	);
}

/**
 * The tiles.
 *
 * @param {Object} props         Props.
 * @param {Object} props.context Dashboard context.
 * @return {Element} Tiles.
 */
export default function SummaryTiles( { context } ) {
	const { summary, tiles } = context;

	if ( summary.error ) {
		return (
			<div className="modal-kit-tiles is-error">
				<PanelError
					title={ __( 'Couldn’t load the numbers', 'modal-kit' ) }
					error={ summary.error }
					onRetry={ summary.retry }
				/>
			</div>
		);
	}

	if ( ! summary.data ) {
		return (
			<div
				className="modal-kit-tiles is-loading"
				aria-hidden="true"
				style={ { '--modal-kit-tiles': tiles.length || 4 } }
			>
				{ ( tiles.length ? tiles : [ 1, 2, 3, 4 ] ).map(
					( tile, index ) => (
						<div
							className="modal-kit-tile"
							key={ tile.id ?? index }
						>
							<Skeleton variant="label" />
							<Skeleton variant="value" />
							<Skeleton variant="note" />
						</div>
					)
				) }
			</div>
		);
	}

	return (
		<PanelUpdating isUpdating={ summary.isUpdating }>
			<div
				className="modal-kit-tiles"
				style={ { '--modal-kit-tiles': tiles.length } }
			>
				{ tiles.map( ( tile ) => (
					<div className="modal-kit-tile" key={ tile.id }>
						<span className="modal-kit-tile__label">
							{ tile.label }
						</span>
						<span className="modal-kit-tile__value">
							{ tile.value( summary.data, context ) }
						</span>
						<Note note={ tile.note?.( summary.data, context ) } />
					</div>
				) ) }
			</div>
			{ summary.data.counting === false && (
				<p className="modal-kit-tiles__off">
					{ __(
						'Usage counts are off, so these numbers aren’t growing.',
						'modal-kit'
					) }{ ' ' }
					{ context.data.can.settings && (
						<a href={ context.data.urls.dashboard }>
							{ __( 'Turn them on', 'modal-kit' ) }
						</a>
					) }
				</p>
			) }
		</PanelUpdating>
	);
}
