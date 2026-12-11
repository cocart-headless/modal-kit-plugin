/**
 * Needs a look: problems the site's checks found, errors first, each with
 * its one-click fix, a link to the place to change it, or Ignore. A fix
 * leaves a "Fixed" row that can be undone for a day. Below them, modals
 * going live soon.
 */
import { speak } from '@wordpress/a11y';
import apiFetch from '@wordpress/api-fetch';
import { Button } from '@wordpress/components';
import { useState } from '@wordpress/element';
import { __, _n, sprintf } from '@wordpress/i18n';

import {
	errorMessage,
	PanelError,
	PanelSlow,
	PanelUpdating,
	Skeleton,
} from '../../components/loading';
import { checkedLabel, dayOf, sinceLabel, startsLabel } from '../words';

/**
 * The badges next to the title: how many errors and warnings.
 *
 * @param {Object} props         Props.
 * @param {Object} props.context Dashboard context.
 * @return {Element|null} Badges and the last check.
 */
export function HealthActions( { context } ) {
	const { health } = context;
	const [ busy, setBusy ] = useState( false );

	if ( ! health?.data ) {
		return null;
	}

	const { problems, checked } = health.data;
	const errors = problems.filter(
		( problem ) => problem.severity === 'error'
	).length;
	const warnings = problems.length - errors;

	const checkNow = () => {
		setBusy( true );
		apiFetch( { path: '/modal-kit/v1/health/check', method: 'POST' } )
			.then( ( next ) => {
				health.setData( next );
				speak(
					next.problems.length
						? sprintf(
								/* translators: %d: number of problems. */
								_n(
									'Checked. %d thing needs a look.',
									'Checked. %d things need a look.',
									next.problems.length,
									'modal-kit'
								),
								next.problems.length
							)
						: __( 'Checked. Nothing needs a look.', 'modal-kit' )
				);
			} )
			.catch( ( error ) => speak( errorMessage( error ), 'assertive' ) )
			.finally( () => setBusy( false ) );
	};

	return (
		<>
			{ errors > 0 && (
				<span className="modal-kit-health__count is-error">
					{ errors }
					<span className="screen-reader-text">
						{ _n( 'error', 'errors', errors, 'modal-kit' ) }
					</span>
				</span>
			) }
			{ warnings > 0 && (
				<span className="modal-kit-health__count is-warning">
					{ warnings }
					<span className="screen-reader-text">
						{ _n( 'warning', 'warnings', warnings, 'modal-kit' ) }
					</span>
				</span>
			) }
			<span className="modal-kit-panel__meta modal-kit-health__checked">
				{ checkedLabel( checked, Math.floor( Date.now() / 1000 ) ) }
				{ ' · ' }
				<Button
					variant="link"
					isBusy={ busy }
					accessibleWhenDisabled
					disabled={ busy }
					onClick={ checkNow }
				>
					{ __( 'Check now', 'modal-kit' ) }
				</Button>
			</span>
		</>
	);
}

/**
 * The words for a failed action: the site's own message when it has one.
 *
 * @param {Object} error apiFetch error.
 * @return {string} Message.
 */
function actionError( error ) {
	return error?.message && error?.code !== 'fetch_error'
		? error.message
		: errorMessage( error );
}

/**
 * One problem and its actions.
 *
 * @param {Object}                                                      props         Props.
 * @param {Object}                                                      props.problem Problem.
 * @param {(action: string, id: string, done: string) => Promise<void>} props.onAct   Runs fix, undo or ignore.
 * @param {number}                                                      props.now     Now (seconds).
 * @return {Element} Row.
 */
function Problem( { problem, onAct, now } ) {
	const [ busy, setBusy ] = useState( '' );
	const [ failed, setFailed ] = useState( '' );
	const titleId = `modal-kit-health-${ problem.id.replace(
		/[^A-Za-z0-9_-]/g,
		'-'
	) }`;

	const act = ( action, done ) => {
		setBusy( action );
		setFailed( '' );
		onAct( action, problem.id, done ).catch( ( error ) => {
			setBusy( '' );
			setFailed( actionError( error ) );
		} );
	};

	return (
		<li
			className={ `modal-kit-health__problem is-${ problem.severity }` }
			aria-labelledby={ titleId }
		>
			<span className="modal-kit-health__icon" aria-hidden="true">
				!
			</span>
			<div className="modal-kit-health__main">
				<div className="modal-kit-health__head">
					<strong id={ titleId }>
						<span className="screen-reader-text">
							{ problem.severity === 'error'
								? __( 'Error:', 'modal-kit' )
								: __( 'Warning:', 'modal-kit' ) }{ ' ' }
						</span>
						{ problem.title }
					</strong>
					<span className="modal-kit-health__since">
						{ sinceLabel( problem, now ) }
					</span>
				</div>
				<p>{ problem.text }</p>
				{ problem.note && (
					<p className="modal-kit-health__note">{ problem.note }</p>
				) }
				{ problem.actions.length > 0 && (
					<div className="modal-kit-health__actions">
						{ problem.actions.map( ( action, index ) => {
							if ( action.type === 'link' ) {
								return (
									<Button
										key={ index }
										variant="link"
										href={ action.url }
									>
										{ action.label }
									</Button>
								);
							}

							const isFix = action.type === 'fix';

							return (
								<Button
									key={ index }
									variant={
										// eslint-disable-next-line no-nested-ternary
										isFix
											? problem.severity === 'error'
												? 'primary'
												: 'secondary'
											: 'link'
									}
									isBusy={ busy === action.type }
									accessibleWhenDisabled
									disabled={ Boolean( busy ) }
									onClick={ () =>
										act(
											action.type,
											isFix
												? __( 'Fixed.', 'modal-kit' )
												: __( 'Ignored.', 'modal-kit' )
										)
									}
								>
									{ action.label }
								</Button>
							);
						} ) }
					</div>
				) }
				{ failed && (
					<p className="modal-kit-health__failed" role="alert">
						{ failed }
					</p>
				) }
			</div>
		</li>
	);
}

/**
 * A fixed problem, with Undo while it can be undone.
 *
 * @param {Object}                                                      props       Props.
 * @param {Object}                                                      props.fixed Fixed item ({ id, text, canUndo }).
 * @param {(action: string, id: string, done: string) => Promise<void>} props.onAct Runs undo.
 * @return {Element} Row.
 */
function Fixed( { fixed, onAct } ) {
	const [ busy, setBusy ] = useState( false );
	const [ failed, setFailed ] = useState( '' );

	return (
		<li className="modal-kit-health__fixed">
			<span className="modal-kit-health__icon" aria-hidden="true" />
			<div className="modal-kit-health__main">
				<p>
					<strong>{ __( 'Fixed:', 'modal-kit' ) }</strong>{ ' ' }
					{ fixed.text }
				</p>
				{ failed && (
					<p className="modal-kit-health__failed" role="alert">
						{ failed }
					</p>
				) }
			</div>
			{ fixed.canUndo && (
				<Button
					variant="link"
					isBusy={ busy }
					accessibleWhenDisabled
					disabled={ busy }
					onClick={ () => {
						setBusy( true );
						setFailed( '' );
						onAct(
							'undo',
							fixed.id,
							__( 'Undone.', 'modal-kit' )
						).catch( ( error ) => {
							setBusy( false );
							setFailed( actionError( error ) );
						} );
					} }
				>
					{ __( 'Undo', 'modal-kit' ) }
				</Button>
			) }
		</li>
	);
}

/**
 * The panel while it loads.
 *
 * @return {Element} Placeholder.
 */
function Loading() {
	return (
		<div className="modal-kit-health is-loading" aria-hidden="true">
			{ [ 70, 55 ].map( ( width ) => (
				<div className="modal-kit-health__skeleton" key={ width }>
					<Skeleton width={ `${ width }%` } />
					<Skeleton width="90%" />
					<Skeleton variant="short" />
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
export default function HealthPanel( { context } ) {
	const { health } = context;
	const [ showMonth, setShowMonth ] = useState( false );

	if ( health.error ) {
		return (
			<PanelError
				title={ __( 'Couldn’t load the checks', 'modal-kit' ) }
				error={ health.error }
				onRetry={ health.retry }
			/>
		);
	}

	if ( health.isSlow ) {
		return (
			<PanelSlow
				title={ __( 'Still loading the checks', 'modal-kit' ) }
			/>
		);
	}

	if ( health.isLoading || ! health.data ) {
		return <Loading />;
	}

	const { problems, fixed, fixedThisMonth, upcoming, clashNote } =
		health.data;
	const now = Math.floor( Date.now() / 1000 );
	const recent = fixed.filter( ( item ) => item.recent );
	const older = fixed.filter( ( item ) => item.month && ! item.recent );

	const onAct = ( action, id, done ) =>
		apiFetch( {
			path: `/modal-kit/v1/health/${ id }/${ action }`,
			method: 'POST',
		} ).then( ( next ) => {
			health.setData( next );
			speak( done );
		} );

	const empty = ! problems.length && ! recent.length && ! upcoming.length;

	return (
		<PanelUpdating isUpdating={ health.isUpdating }>
			<div className="modal-kit-health">
				{ empty && (
					<p className="modal-kit-panel__empty">
						{ __( 'Nothing needs a look.', 'modal-kit' ) }
					</p>
				) }
				{ ( problems.length > 0 || recent.length > 0 ) && (
					<ul className="modal-kit-health__list">
						{ problems.map( ( problem ) => (
							<Problem
								key={ problem.id }
								problem={ problem }
								onAct={ onAct }
								now={ now }
							/>
						) ) }
						{ recent.map( ( item ) => (
							<Fixed
								key={ item.id }
								fixed={ item }
								onAct={ onAct }
							/>
						) ) }
					</ul>
				) }
				{ upcoming.length > 0 && (
					<ul
						className="modal-kit-health__list is-upcoming"
						aria-label={ __( 'Going live soon', 'modal-kit' ) }
					>
						{ upcoming.map( ( item ) => (
							<li
								key={ item.id }
								className="modal-kit-health__upcoming"
							>
								<span
									className="modal-kit-health__icon"
									aria-hidden="true"
								/>
								<div className="modal-kit-health__main">
									<strong>{ item.title }</strong>
									<p>{ startsLabel( item, now ) }</p>
								</div>
								{ item.editUrl && (
									<a href={ item.editUrl }>
										{ __( 'Edit', 'modal-kit' ) }
										<span className="screen-reader-text">
											{ ' ' }
											{ item.title }
										</span>
									</a>
								) }
							</li>
						) ) }
					</ul>
				) }
				{ ( fixedThisMonth > 0 || clashNote ) && (
					<div className="modal-kit-panel__footer">
						{ fixedThisMonth > 0 &&
							( older.length > 0 ? (
								<Button
									variant="link"
									aria-expanded={ showMonth }
									onClick={ () =>
										setShowMonth( ! showMonth )
									}
								>
									{ sprintf(
										/* translators: %d: number of problems fixed. */
										_n(
											'%d fixed this month',
											'%d fixed this month',
											fixedThisMonth,
											'modal-kit'
										),
										fixedThisMonth
									) }
									<span aria-hidden="true">
										{ showMonth ? ' ▴' : ' ▾' }
									</span>
								</Button>
							) : (
								<span>
									{ sprintf(
										/* translators: %d: number of problems fixed. */
										_n(
											'%d fixed this month',
											'%d fixed this month',
											fixedThisMonth,
											'modal-kit'
										),
										fixedThisMonth
									) }
								</span>
							) ) }
						{ clashNote && (
							<span>
								{ __(
									'Button styles are checked when you preview a modal.',
									'modal-kit'
								) }
							</span>
						) }
					</div>
				) }
				{ showMonth && older.length > 0 && (
					<ul className="modal-kit-health__month">
						{ older.map( ( item ) => (
							<li key={ item.id }>
								<span>{ dayOf( item.at ) }</span> { item.text }
							</li>
						) ) }
					</ul>
				) }
			</div>
		</PanelUpdating>
	);
}
