/**
 * Where they're seen: the share of times shown on phones, computers and
 * tablets, each modal's split and click rate, and a hint when a modal does
 * much worse on phones than on computers.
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
import { number, percent } from '../format';
import { rateLine } from '../words';

/**
 * Most modals listed.
 */
const MAX_ROWS = 5;

/**
 * The devices, in the order they're drawn.
 *
 * @return {{ id: string, label: string }[]} Devices.
 */
export function devices() {
	return [
		{ id: 'mobile', label: __( 'Mobile', 'modal-kit' ) },
		{ id: 'desktop', label: __( 'Desktop', 'modal-kit' ) },
		{ id: 'tablet', label: __( 'Tablet', 'modal-kit' ) },
	];
}

/**
 * A bar split by device.
 *
 * @param {Object} props        Props.
 * @param {Object} props.counts Times shown by device.
 * @param {string} props.label  Accessible label.
 * @return {Element} Bar.
 */
function Split( { counts, label } ) {
	const total = devices().reduce(
		( sum, device ) => sum + ( counts[ device.id ] || 0 ),
		0
	);

	return (
		<span className="modal-kit-split" role="img" aria-label={ label }>
			{ devices().map( ( device ) =>
				counts[ device.id ] ? (
					<span
						key={ device.id }
						className={ `is-${ device.id }` }
						style={ {
							width: `${ ( counts[ device.id ] / total ) * 100 }%`,
						} }
					/>
				) : null
			) }
		</span>
	);
}

/**
 * "Mobile 1,204, Desktop 512, Tablet 40", for a bar's label.
 *
 * @param {Object} counts Times shown by device.
 * @return {string} Words.
 */
function splitWords( counts ) {
	return devices()
		.map( ( device ) =>
			sprintf(
				/* translators: 1: device, e.g. Mobile, 2: number. */
				__( '%1$s %2$s', 'modal-kit' ),
				device.label,
				number( counts[ device.id ] || 0 )
			)
		)
		.join( ', ' );
}

/**
 * The panel while it loads.
 *
 * @return {Element} Placeholder.
 */
function Loading() {
	return (
		<div className="modal-kit-devices is-loading" aria-hidden="true">
			<Skeleton variant="block" />
			{ [ 60, 45, 50 ].map( ( width ) => (
				<div className="modal-kit-devices__skeleton" key={ width }>
					<Skeleton width={ `${ width }%` } />
					<Skeleton />
					<Skeleton variant="short" />
				</div>
			) ) }
		</div>
	);
}

/**
 * The suggestion to use a bottom sheet on phones.
 *
 * @param {Object}     props          Props.
 * @param {Object}     props.hint     Hint ({ id, title, mobileRate, desktopRate }).
 * @param {() => void} props.onChange Reloads the panel.
 * @return {Element} Notice.
 */
function Hint( { hint, onChange } ) {
	const [ busy, setBusy ] = useState( false );
	const [ failed, setFailed ] = useState( '' );

	const applySheet = () => {
		setBusy( true );
		setFailed( '' );
		apiFetch( {
			path: `/modal-kit/v1/dashboard/modals/${ hint.id }`,
			method: 'POST',
			data: { mobileLayout: 'sheet' },
		} )
			.then( ( result ) => {
				onChange( {
					id: hint.id,
					title: hint.title,
					previous: result.previous.mobileLayout,
				} );
				speak(
					sprintf(
						/* translators: %s: modal title. */
						__(
							'%s now uses a bottom sheet on mobile.',
							'modal-kit'
						),
						hint.title
					)
				);
			} )
			.catch( ( error ) => {
				setBusy( false );
				setFailed(
					error?.message && error?.code !== 'fetch_error'
						? error.message
						: errorMessage( error )
				);
			} );
	};

	return (
		<div className="modal-kit-devices__hint">
			<span className="modal-kit-devices__info" aria-hidden="true">
				i
			</span>
			<p>
				{ sprintf(
					/* translators: 1: modal title, 2: click rate on mobile, 3: click rate on desktop. */
					__(
						'%1$s gets less than half the clicks on mobile (%2$s) that it gets on desktop (%3$s). A bottom sheet keeps its buttons within reach of a thumb.',
						'modal-kit'
					),
					hint.title,
					percent( hint.mobileRate, 1 ),
					percent( hint.desktopRate, 1 )
				) }
				{ failed && (
					<span className="modal-kit-health__failed" role="alert">
						{ ' ' }
						{ failed }
					</span>
				) }
			</p>
			<Button
				variant="secondary"
				isBusy={ busy }
				accessibleWhenDisabled
				disabled={ busy }
				onClick={ applySheet }
			>
				{ __( 'Use a bottom sheet on mobile', 'modal-kit' ) }
			</Button>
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
export default function DevicesPanel( { context } ) {
	const { seen } = context;
	const [ changed, setChanged ] = useState( null );

	if ( seen.error ) {
		return (
			<PanelError
				title={ __(
					'Couldn’t load where modals are seen',
					'modal-kit'
				) }
				error={ seen.error }
				onRetry={ seen.retry }
			/>
		);
	}

	if ( seen.isSlow ) {
		return (
			<PanelSlow
				title={ __(
					'Still loading where modals are seen',
					'modal-kit'
				) }
			/>
		);
	}

	if ( seen.isLoading || ! seen.data ) {
		return <Loading />;
	}

	const { totals, modals, hint } = seen.data;
	const total = devices().reduce(
		( sum, device ) => sum + ( totals[ device.id ] || 0 ),
		0
	);

	if ( ! total ) {
		return (
			<p className="modal-kit-panel__empty">
				{ __(
					'Nothing was shown in this period, so there’s no split by device yet.',
					'modal-kit'
				) }
			</p>
		);
	}

	const rows = modals.slice( 0, MAX_ROWS );

	const undo = () =>
		apiFetch( {
			path: `/modal-kit/v1/dashboard/modals/${ changed.id }`,
			method: 'POST',
			data: { mobileLayout: changed.previous },
		} )
			.then( () => {
				setChanged( null );
				seen.retry();
				speak( __( 'Undone.', 'modal-kit' ) );
			} )
			.catch( ( error ) =>
				speak( error?.message || errorMessage( error ), 'assertive' )
			);

	return (
		<PanelUpdating isUpdating={ seen.isUpdating }>
			<div className="modal-kit-devices">
				<ul className="modal-kit-devices__legend">
					{ devices().map( ( device ) => (
						<li key={ device.id } className={ `is-${ device.id }` }>
							<span aria-hidden="true" />
							{ sprintf(
								/* translators: 1: device, e.g. Mobile, 2: share, e.g. 68%. */
								__( '%1$s %2$s', 'modal-kit' ),
								device.label,
								percent( totals[ device.id ] || 0, total )
							) }
						</li>
					) ) }
				</ul>
				<Split
					counts={ totals }
					label={ sprintf(
						/* translators: %s: e.g. "Mobile 1,204, Desktop 512, Tablet 40". */
						__( 'Times shown by device: %s', 'modal-kit' ),
						splitWords( totals )
					) }
				/>
				{ rows.length > 0 && (
					<table className="modal-kit-devices__table">
						<thead>
							<tr>
								<th scope="col">
									{ __( 'Modal', 'modal-kit' ) }
								</th>
								<th scope="col">
									{ __(
										'Times shown by device',
										'modal-kit'
									) }
								</th>
								<th scope="col">
									{ __( 'Click rate', 'modal-kit' ) }
								</th>
							</tr>
						</thead>
						<tbody>
							{ rows.map( ( row ) => (
								<tr key={ row.id }>
									<th scope="row">
										<a href={ row.editUrl }>
											{ row.title }
										</a>
									</th>
									<td>
										<Split
											counts={ row.shown }
											label={ splitWords( row.shown ) }
										/>
									</td>
									<td>
										<span className="modal-kit-devices__rates">
											<span>
												{ rateLine( row, 'mobile' ) }
											</span>
											<span>
												{ rateLine( row, 'desktop' ) }
											</span>
										</span>
									</td>
								</tr>
							) ) }
						</tbody>
					</table>
				) }
				{ changed && (
					<p className="modal-kit-devices__done">
						{ sprintf(
							/* translators: %s: modal title. */
							__(
								'%s now uses a bottom sheet on mobile.',
								'modal-kit'
							),
							changed.title
						) }{ ' ' }
						<Button variant="link" onClick={ undo }>
							{ __( 'Undo', 'modal-kit' ) }
						</Button>
					</p>
				) }
				{ hint && hint.id !== changed?.id && (
					<Hint
						hint={ hint }
						onChange={ ( next ) => {
							setChanged( next );
							seen.retry();
						} }
					/>
				) }
			</div>
		</PanelUpdating>
	);
}
