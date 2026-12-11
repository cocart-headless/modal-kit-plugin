/**
 * Loading states shared by the admin pages: a shimmering placeholder, a
 * panel that's updating (old data dimmed, a thin bar, status text) and a
 * panel that failed (message, Try again, details). Plus the hook that
 * loads one REST path and keeps the last result while it reloads.
 */
import apiFetch from '@wordpress/api-fetch';
import { Button, Spinner } from '@wordpress/components';
import { useCallback, useEffect, useRef, useState } from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';

import './style.scss';

/**
 * How long a load takes before it counts as slow.
 */
export const SLOW_AFTER = 8000;

/**
 * A grey placeholder bar. Shimmers, except under reduced motion.
 *
 * @param {Object} props           Props.
 * @param {string} [props.variant] line, short, label, value, note, block or dot.
 * @param {string} [props.width]   CSS width.
 * @return {Element} Placeholder.
 */
export function Skeleton( { variant = 'line', width } ) {
	return (
		<span
			className={ `modal-kit-skeleton is-${ variant }` }
			style={ width ? { width } : undefined }
			aria-hidden="true"
		/>
	);
}

/**
 * Old content, dimmed, with a thin progress bar while it updates.
 *
 * @param {Object}  props            Props.
 * @param {boolean} props.isUpdating Whether it's updating.
 * @param {Element} props.children   Content.
 * @return {Element} Wrapper.
 */
export function PanelUpdating( { isUpdating, children } ) {
	return (
		<div
			className={ `modal-kit-updating${
				isUpdating ? ' is-updating' : ''
			}` }
			aria-busy={ isUpdating || undefined }
		>
			{ children }
			{ isUpdating && (
				<span className="modal-kit-updating__bar" aria-hidden="true" />
			) }
		</div>
	);
}

/**
 * "Still loading", for a panel past SLOW_AFTER without data.
 *
 * @param {Object} props       Props.
 * @param {string} props.title What's loading, e.g. "Still loading your modals".
 * @return {Element} Message.
 */
export function PanelSlow( { title } ) {
	return (
		<div className="modal-kit-panel-state" role="status">
			<Spinner />
			<p className="modal-kit-panel-state__title">{ title }</p>
			<p>{ __( 'This is taking longer than usual.', 'modal-kit' ) }</p>
		</div>
	);
}

/**
 * The words for a failed request.
 *
 * @param {Object} error apiFetch error.
 * @return {string} Message.
 */
export function errorMessage( error ) {
	const status = error?.data?.status;

	if ( status === 504 || status === 503 || error?.code === 'timeout' ) {
		return sprintf(
			/* translators: %d: HTTP status code. */
			__( 'The site didn’t answer in time (error %d).', 'modal-kit' ),
			status || 504
		);
	}

	if ( error?.code === 'fetch_error' ) {
		return __(
			'The site couldn’t be reached. Check your connection.',
			'modal-kit'
		);
	}

	if ( status === 401 || status === 403 ) {
		return __( 'You can’t see this part of the Dashboard.', 'modal-kit' );
	}

	return status
		? sprintf(
				/* translators: %d: HTTP status code. */
				__( 'The site answered with an error (%d).', 'modal-kit' ),
				status
			)
		: __( 'Something went wrong while loading.', 'modal-kit' );
}

/**
 * A panel that couldn't load.
 *
 * @param {Object}     props         Props.
 * @param {string}     props.title   e.g. "Couldn’t load your modals".
 * @param {Object}     props.error   apiFetch error.
 * @param {() => void} props.onRetry Try again.
 * @return {Element} Message.
 */
export function PanelError( { title, error, onRetry } ) {
	const [ showDetails, setShowDetails ] = useState( false );
	const details = [ error?.code, error?.message ]
		.filter( Boolean )
		.join( ': ' );

	return (
		<div className="modal-kit-panel-state is-error">
			<span className="modal-kit-panel-state__icon" aria-hidden="true">
				!
			</span>
			<p className="modal-kit-panel-state__title">{ title }</p>
			<p>
				{ errorMessage( error ) }{ ' ' }
				{ __( 'The rest of the Dashboard still works.', 'modal-kit' ) }
			</p>
			<div className="modal-kit-panel-state__actions">
				<Button variant="secondary" onClick={ onRetry }>
					{ __( 'Try again', 'modal-kit' ) }
				</Button>
				{ details && (
					<Button
						variant="link"
						aria-expanded={ showDetails }
						onClick={ () => setShowDetails( ! showDetails ) }
					>
						{ __( 'Details', 'modal-kit' ) }
					</Button>
				) }
			</div>
			{ showDetails && details && (
				<code className="modal-kit-panel-state__details">
					{ details }
				</code>
			) }
		</div>
	);
}

/**
 * Loads a REST path. Keeps the last data while a new path loads, so a
 * panel can dim it instead of blanking out.
 *
 * @param {string|null} path REST path (null waits).
 * @return {{ data: (Object|Array|undefined), error: Object|null, isLoading: boolean, isUpdating: boolean, isSlow: boolean, retry: () => void, setData: (data: (Object|Array)) => void }} State.
 */
export function useRestData( path ) {
	const [ state, setState ] = useState( {
		data: undefined,
		error: null,
		loading: Boolean( path ),
		slow: false,
	} );
	const [ attempt, setAttempt ] = useState( 0 );
	const current = useRef( 0 );

	useEffect( () => {
		if ( ! path ) {
			return undefined;
		}

		const request = ++current.current;
		const slow = setTimeout( () => {
			if ( request === current.current ) {
				setState( ( prev ) => ( { ...prev, slow: true } ) );
			}
		}, SLOW_AFTER );

		setState( ( prev ) => ( {
			...prev,
			error: null,
			loading: true,
			slow: false,
		} ) );

		apiFetch( { path } )
			.then( ( data ) => {
				if ( request === current.current ) {
					setState( {
						data,
						error: null,
						loading: false,
						slow: false,
					} );
				}
			} )
			.catch( ( error ) => {
				if ( request === current.current ) {
					setState( ( prev ) => ( {
						...prev,
						error: error ?? {},
						loading: false,
						slow: false,
					} ) );
				}
			} )
			.finally( () => clearTimeout( slow ) );

		return () => clearTimeout( slow );
	}, [ path, attempt ] );

	const retry = useCallback( () => setAttempt( ( n ) => n + 1 ), [] );

	// An action answered with fresh data: show it, and drop a load still on
	// its way, which would bring back what was there before.
	const setData = useCallback( ( data ) => {
		++current.current;
		setState( { data, error: null, loading: false, slow: false } );
	}, [] );

	return {
		data: state.data,
		error: state.error,
		isLoading: state.loading && state.data === undefined,
		isUpdating: state.loading && state.data !== undefined,
		isSlow: state.slow && state.data === undefined,
		retry,
		setData,
	};
}
