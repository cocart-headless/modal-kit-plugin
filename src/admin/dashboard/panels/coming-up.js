/**
 * Coming up: the next 30 days of modals on a timeline, and the days two or
 * more of them wait to open on the same page while the site lets fewer open
 * by themselves. A bar, corner or inline modal in the overlap can be let
 * show alongside the others in one click.
 */
import { speak } from '@wordpress/a11y';
import apiFetch from '@wordpress/api-fetch';
import { Button } from '@wordpress/components';
import { useState } from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';

import {
	errorMessage,
	PanelError,
	PanelSlow,
	PanelUpdating,
	Skeleton,
} from '../../components/loading';
import { shortDay } from '../format';
import { barLabel, conflictText, DAYS, placeOf, rangeOf } from '../words';

/**
 * The panel while it loads.
 *
 * @return {Element} Placeholder.
 */
function Loading() {
	return (
		<div className="modal-kit-timeline is-loading" aria-hidden="true">
			{ [ 30, 55, 45 ].map( ( width ) => (
				<div className="modal-kit-timeline__row" key={ width }>
					<Skeleton width="70%" />
					<Skeleton width={ `${ width }%` } />
				</div>
			) ) }
		</div>
	);
}

/**
 * One overlap and its fix.
 *
 * @param {Object}                              props          Props.
 * @param {Object}                              props.conflict Overlap.
 * @param {number}                              props.limit    Site's limit per page.
 * @param {Object[]}                            props.rows     Schedule rows.
 * @param {(conflict: Object) => Promise<void>} props.onAllow  Lets its bar, corner or inline modal show alongside the others.
 * @return {Element} Notice.
 */
function Overlap( { conflict, limit, rows, onAllow } ) {
	const [ busy, setBusy ] = useState( false );
	const [ failed, setFailed ] = useState( '' );
	const allow = rows.find( ( row ) => row.id === conflict.allow );
	const last = rows.find(
		( row ) => row.id === conflict.modals[ conflict.modals.length - 1 ]
	);

	return (
		<div className="modal-kit-timeline__overlap">
			<span className="modal-kit-health__icon" aria-hidden="true">
				!
			</span>
			<p>
				<strong>
					{ rangeOf( conflict.from, conflict.to ) }
					{ __( ':', 'modal-kit' ) }
				</strong>{ ' ' }
				{ conflictText( conflict, limit ) }
				{ failed && (
					<span className="modal-kit-health__failed" role="alert">
						{ ' ' }
						{ failed }
					</span>
				) }
			</p>
			<div className="modal-kit-timeline__actions">
				{ allow && (
					<Button
						variant="secondary"
						isBusy={ busy }
						accessibleWhenDisabled
						disabled={ busy }
						onClick={ () => {
							setBusy( true );
							setFailed( '' );
							onAllow( conflict ).catch( ( error ) => {
								setBusy( false );
								setFailed(
									error?.message &&
										error?.code !== 'fetch_error'
										? error.message
										: errorMessage( error )
								);
							} );
						} }
					>
						{ sprintf(
							/* translators: %s: modal title. */
							__( 'Let %s show too', 'modal-kit' ),
							allow.title
						) }
					</Button>
				) }
				{ last?.editUrl && (
					<Button variant="link" href={ last.editUrl }>
						{ sprintf(
							/* translators: %s: modal title. */
							__( 'Edit where %s shows', 'modal-kit' ),
							last.title
						) }
					</Button>
				) }
			</div>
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
export default function ComingUpPanel( { context } ) {
	const { schedule, health } = context;
	const [ undo, setUndo ] = useState( null );

	if ( schedule.error ) {
		return (
			<PanelError
				title={ __( 'Couldn’t load what’s coming up', 'modal-kit' ) }
				error={ schedule.error }
				onRetry={ schedule.retry }
			/>
		);
	}

	if ( schedule.isSlow ) {
		return (
			<PanelSlow
				title={ __( 'Still loading what’s coming up', 'modal-kit' ) }
			/>
		);
	}

	if ( schedule.isLoading || ! schedule.data ) {
		return <Loading />;
	}

	const { from, modals: rows, conflicts, limit } = schedule.data;
	const ticks = [ 0, 7, 14, 21, 28 ];

	/**
	 * Turns "Can show alongside other modals" on or off for a modal. When
	 * Needs a look lists the same overlap, its fix and undo do it, so the
	 * two panels agree and the fix shows there with Undo too.
	 *
	 * @param {Object}  change         What to change.
	 * @param {number}  change.id      Modal.
	 * @param {boolean} change.value   On or off.
	 * @param {string}  [change.check] Needs a look problem id.
	 * @return {Promise<void>} Done.
	 */
	const setConcurrent = ( { id, value, check } ) =>
		( check
			? apiFetch( {
					path: `/modal-kit/v1/health/${ check }/${ value ? 'fix' : 'undo' }`,
					method: 'POST',
				} ).then( ( next ) => health.setData( next ) )
			: apiFetch( {
					path: `/modal-kit/v1/dashboard/modals/${ id }`,
					method: 'POST',
					data: { allowConcurrent: value },
				} )
		).then( () => schedule.retry() );

	const onAllow = ( conflict ) => {
		const id = conflict.allow;
		const title = rows.find( ( row ) => row.id === id )?.title ?? '';
		const problem = `overlap:${ conflict.modals.join( '-' ) }`;
		const check = health?.data?.problems.some(
			( item ) =>
				item.id === problem &&
				item.actions.some( ( action ) => action.type === 'fix' )
		)
			? problem
			: '';

		return setConcurrent( { id, value: true, check } ).then( () => {
			setUndo( { id, title, check } );
			speak(
				sprintf(
					/* translators: %s: modal title. */
					__(
						'%s can now show alongside other modals.',
						'modal-kit'
					),
					title
				)
			);
		} );
	};

	if ( ! rows.length ) {
		return (
			<p className="modal-kit-panel__empty">
				{ __(
					'Nothing is live or scheduled for the next 30 days.',
					'modal-kit'
				) }
			</p>
		);
	}

	return (
		<PanelUpdating isUpdating={ schedule.isUpdating }>
			<div className="modal-kit-timeline">
				<div className="modal-kit-timeline__scale" aria-hidden="true">
					<span />
					<div className="modal-kit-timeline__ticks">
						{ ticks.map( ( day ) => {
							const date = new Date(
								Date.parse( `${ from }T00:00:00Z` ) +
									day * 86400000
							)
								.toISOString()
								.slice( 0, 10 );

							return (
								<span
									key={ day }
									className={ day === 0 ? 'is-today' : '' }
									style={ {
										left: `${ ( day / DAYS ) * 100 }%`,
									} }
								>
									{ day === 0
										? sprintf(
												/* translators: %s: date, e.g. Dec 3. */
												__( 'Today, %s', 'modal-kit' ),
												shortDay( date )
											)
										: shortDay( date ) }
								</span>
							);
						} ) }
					</div>
				</div>
				<ul className="modal-kit-timeline__rows">
					{ rows.map( ( row ) => {
						const undated = row.status === 'draft' && ! row.from;
						const place = undated
							? { left: 0, width: 100 }
							: placeOf( from, row.from, row.to );
						// A short bar's words go beside it, on the roomier side.
						let outside = '';

						if ( ! undated && place.width < 25 ) {
							outside =
								place.left + place.width > 60
									? 'is-before'
									: 'is-after';
						}
						const overlaps = conflicts.filter( ( conflict ) =>
							conflict.modals.includes( row.id )
						);

						return (
							<li
								key={ row.id }
								className="modal-kit-timeline__row"
							>
								<a
									className="modal-kit-timeline__name"
									href={ row.editUrl }
								>
									{ row.title }
								</a>
								<div className="modal-kit-timeline__track">
									<span
										className={ [
											'modal-kit-timeline__bar',
											`is-${ row.status }`,
											undated ? 'is-undated' : '',
											row.from && ! row.to
												? 'is-open-ended'
												: '',
											outside
												? `is-outside ${ outside }`
												: '',
										]
											.filter( Boolean )
											.join( ' ' ) }
										style={ {
											insetInlineStart: `${ place.left }%`,
											width: `${ place.width }%`,
										} }
									>
										<span className="modal-kit-timeline__label">
											{ barLabel( row ) }
										</span>
									</span>
									{ overlaps.map( ( conflict ) => {
										const spot = placeOf(
											from,
											conflict.from,
											conflict.to
										);

										return (
											<span
												key={ conflict.modals.join(
													'-'
												) }
												className="modal-kit-timeline__clash"
												aria-hidden="true"
												style={ {
													insetInlineStart: `${ spot.left }%`,
													width: `${ spot.width }%`,
												} }
											/>
										);
									} ) }
								</div>
							</li>
						);
					} ) }
				</ul>
				{ conflicts.map( ( conflict ) => (
					<Overlap
						key={ `${ conflict.modals.join( '-' ) }-${
							conflict.from
						}` }
						conflict={ conflict }
						limit={ limit }
						rows={ rows }
						onAllow={ onAllow }
					/>
				) ) }
				{ undo && (
					<p className="modal-kit-timeline__done">
						{ sprintf(
							/* translators: %s: modal title. */
							__(
								'%s can now show alongside other modals.',
								'modal-kit'
							),
							undo.title
						) }{ ' ' }
						<Button
							variant="link"
							onClick={ () =>
								setConcurrent( { ...undo, value: false } )
									.then( () => {
										setUndo( null );
										speak( __( 'Undone.', 'modal-kit' ) );
									} )
									.catch( ( error ) =>
										speak(
											error?.message ||
												errorMessage( error ),
											'assertive'
										)
									)
							}
						>
							{ __( 'Undo', 'modal-kit' ) }
						</Button>
					</p>
				) }
				{ conflicts.some( ( conflict ) => conflict.allow ) && (
					<p className="modal-kit-timeline__note">
						{ __(
							'Bars, corners and inline modals can be allowed alongside other modals, because they don’t cover the page.',
							'modal-kit'
						) }
					</p>
				) }
			</div>
		</PanelUpdating>
	);
}
