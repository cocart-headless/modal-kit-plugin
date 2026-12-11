/**
 * Your modals: name with layout and trigger, status, times shown, click
 * rate and a 14-day trend. One row per modal on phones. An add-on changes
 * the columns after the status through the JS filter
 * `modalKit.dashboard.columns`.
 */
import { __, sprintf } from '@wordpress/i18n';
import { applyFilters } from '@wordpress/hooks';

import {
	PanelError,
	PanelSlow,
	PanelUpdating,
	Skeleton,
} from '../../components/loading';
import { number, percent, shortDay } from '../format';

/**
 * Most rows on the Dashboard; the rest are in All Modals.
 */
const MAX_ROWS = 10;

/**
 * The status words.
 *
 * @param {Object} row Modal row.
 * @return {string} Label.
 */
function statusLabel( row ) {
	switch ( row.status ) {
		case 'live':
			return __( 'Live', 'modal-kit' );
		case 'scheduled':
			return row.starts
				? sprintf(
						/* translators: %s: date, e.g. Dec 20. */
						__( 'Scheduled · %s', 'modal-kit' ),
						shortDay( row.starts.slice( 0, 10 ) )
					)
				: __( 'Scheduled', 'modal-kit' );
		case 'ended':
			return __( 'Ended', 'modal-kit' );
		case 'off':
			return __( 'Off', 'modal-kit' );
		case 'private':
			return __( 'Private', 'modal-kit' );
		default:
			return __( 'Draft', 'modal-kit' );
	}
}

/**
 * The counts in the panel's header, e.g. "4 live · 1 scheduled · 1 draft".
 *
 * @param {Object} modals Counts { live, scheduled, drafts }.
 * @return {string} Text.
 */
export function countsLine( modals ) {
	if ( ! modals ) {
		return '';
	}

	return [
		/* translators: %d: number of modals. */
		sprintf( __( '%d live', 'modal-kit' ), modals.live ),
		modals.scheduled
			? /* translators: %d: number of modals. */
				sprintf( __( '%d scheduled', 'modal-kit' ), modals.scheduled )
			: '',
		modals.drafts
			? /* translators: %d: number of drafts. */
				sprintf( __( '%d draft', 'modal-kit' ), modals.drafts )
			: '',
	]
		.filter( Boolean )
		.join( ' · ' );
}

/**
 * Bars for the shown count on each of the last 14 days.
 *
 * @param {Object}   props       Props.
 * @param {number[]} props.trend Shown per day, oldest first.
 * @param {string}   props.title Modal title, for the label.
 * @return {Element} Chart.
 */
function Trend( { trend, title } ) {
	const max = Math.max( ...trend, 0 );

	if ( ! max ) {
		return <span className="modal-kit-trend is-empty" aria-hidden="true" />;
	}

	const width = 6;
	const gap = 2;
	const height = 22;

	return (
		<svg
			className="modal-kit-trend"
			width={ trend.length * ( width + gap ) - gap }
			height={ height }
			viewBox={ `0 0 ${ trend.length * ( width + gap ) - gap } ${ height }` }
			role="img"
			aria-label={ sprintf(
				/* translators: 1: modal title, 2: comma-separated numbers. */
				__(
					'%1$s, times shown each day for 14 days: %2$s',
					'modal-kit'
				),
				title,
				trend.join( ', ' )
			) }
		>
			{ trend.map( ( value, index ) => {
				const bar = value ? Math.max( 2, ( value / max ) * height ) : 1;

				return (
					<rect
						key={ index }
						x={ index * ( width + gap ) }
						y={ height - bar }
						width={ width }
						height={ bar }
					/>
				);
			} ) }
		</svg>
	);
}

/**
 * The columns after the name and status. Each one: { id, label, value( row )
 * (text or an element), isNumber }.
 *
 * @param {Object} context Dashboard context.
 * @return {Object[]} Columns.
 */
export function modalColumns( context ) {
	const own = [
		{
			id: 'shown',
			label: __( 'Shown', 'modal-kit' ),
			isNumber: true,
			value: ( row ) =>
				row.status === 'draft' && ! row.shown
					? '—'
					: number( row.shown ),
		},
		{
			id: 'click-rate',
			label: __( 'Click rate', 'modal-kit' ),
			isNumber: true,
			value: ( row ) => percent( row.clicks, row.shown ),
			note: __(
				'Click rate = clicks on any button or link in the modal ÷ times shown',
				'modal-kit'
			),
		},
		{
			id: 'trend',
			label: __( '14 days', 'modal-kit' ),
			className: 'modal-kit-modals__trend',
			value: ( row ) => (
				<Trend trend={ row.trend ?? [] } title={ row.title } />
			),
		},
	];

	/**
	 * Filters the modal table's columns after the name and status.
	 *
	 * @param {Object[]} columns { id, label, value( row ), isNumber, className, note }.
	 * @param {Object}   context Dashboard context.
	 */
	const columns = applyFilters( 'modalKit.dashboard.columns', own, context );

	return ( Array.isArray( columns ) ? columns : own ).filter(
		( column ) => column?.id && typeof column.value === 'function'
	);
}

/**
 * Class names for a column's cells.
 *
 * @param {Object} column Column.
 * @return {string|undefined} Classes.
 */
function cellClass( column ) {
	return (
		[ column.isNumber ? 'is-number' : '', column.className ?? '' ]
			.filter( Boolean )
			.join( ' ' ) || undefined
	);
}

/**
 * The table while it loads.
 *
 * @return {Element} Rows.
 */
function Loading() {
	return (
		<div className="modal-kit-modals is-loading" aria-hidden="true">
			{ [ 60, 75, 85, 70, 80, 65 ].map( ( width, index ) => (
				<div className="modal-kit-modals__skeleton" key={ index }>
					<span>
						<Skeleton width={ `${ width }%` } />
						<Skeleton variant="short" />
					</span>
					<Skeleton width="60%" />
					<Skeleton width="50%" />
					<Skeleton width="50%" />
					<Skeleton variant="block" />
				</div>
			) ) }
		</div>
	);
}

/**
 * The panel's content.
 *
 * @param {Object} props         Props.
 * @param {Object} props.context Dashboard context.
 * @return {Element} Content.
 */
export default function ModalsPanel( { context } ) {
	const { modals, data } = context;

	if ( modals.error ) {
		return (
			<PanelError
				title={ __( 'Couldn’t load your modals', 'modal-kit' ) }
				error={ modals.error }
				onRetry={ modals.retry }
			/>
		);
	}

	if ( modals.isSlow ) {
		return (
			<PanelSlow
				title={ __( 'Still loading your modals', 'modal-kit' ) }
			/>
		);
	}

	if ( modals.isLoading ) {
		return <Loading />;
	}

	const rows = Array.isArray( modals.data ) ? modals.data : [];
	const columns = modalColumns( context );

	return (
		<PanelUpdating isUpdating={ modals.isUpdating }>
			{ rows.length ? (
				<table className="modal-kit-modals">
					<thead>
						<tr>
							<th scope="col">{ __( 'Modal', 'modal-kit' ) }</th>
							<th scope="col">{ __( 'Status', 'modal-kit' ) }</th>
							{ columns.map( ( column ) => (
								<th
									scope="col"
									key={ column.id }
									className={
										column.isNumber
											? 'is-number'
											: undefined
									}
								>
									{ column.label }
								</th>
							) ) }
						</tr>
					</thead>
					<tbody>
						{ rows.slice( 0, MAX_ROWS ).map( ( row ) => (
							<tr key={ row.id }>
								<th
									scope="row"
									className="modal-kit-modals__name"
								>
									<a href={ row.editUrl }>
										{ row.title ||
											__( '(no title)', 'modal-kit' ) }
									</a>
									<span>{ row.summary }</span>
								</th>
								<td
									className={ `modal-kit-modals__status is-${ row.status }` }
								>
									{ statusLabel( row ) }
									{ ( Array.isArray( row.tags )
										? row.tags
										: []
									).map( ( tag ) => (
										<span
											className="modal-kit-modals__tag"
											key={ tag }
										>
											{ tag }
										</span>
									) ) }
								</td>
								{ columns.map( ( column ) => (
									<td
										key={ column.id }
										className={ cellClass( column ) }
										data-label={
											column.isNumber
												? column.label
												: undefined
										}
									>
										{ column.value( row, context ) }
									</td>
								) ) }
							</tr>
						) ) }
					</tbody>
				</table>
			) : (
				<p className="modal-kit-panel__empty">
					{ __( 'No modals yet.', 'modal-kit' ) }
				</p>
			) }
			<div className="modal-kit-panel__footer">
				<a href={ data.urls.list }>
					{ __( 'View all modals', 'modal-kit' ) }{ ' ' }
					<span aria-hidden="true">→</span>
				</a>
				{ columns
					.filter( ( column ) => column.note )
					.map( ( column ) => (
						<span key={ column.id }>{ column.note }</span>
					) ) }
			</div>
		</PanelUpdating>
	);
}
