/**
 * The status card at the top of Updates (and Pro's License section): a
 * round badge, one line in bold, a line of detail and an action.
 */
import { __ } from '@wordpress/i18n';
import { Button, Spinner } from '@wordpress/components';

import { updateStatus } from './model';

const BADGES = {
	ok: '✓',
	new: '↑',
	warn: '!',
	bad: '✕',
	paused: '❚❚',
};

/**
 * One status.
 *
 * @param {Object}  props          Props.
 * @param {string}  props.tone     ok, new, warn, bad, paused or busy.
 * @param {string}  props.title    The line in bold.
 * @param {Element} props.detail   The line under it.
 * @param {Element} props.action   A button, or nothing.
 * @param {Element} props.children More under the status, such as tiles.
 * @return {Element} Card.
 */
export function StatusCard( { tone, title, detail, action, children } ) {
	return (
		<div className={ `modal-kit-status is-${ tone }` }>
			<div className="modal-kit-status__main">
				<span className="modal-kit-status__badge" aria-hidden="true">
					{ tone === 'busy' ? <Spinner /> : BADGES[ tone ] }
				</span>
				<div className="modal-kit-status__text">
					<p className="modal-kit-status__title" role="status">
						{ title }
					</p>
					{ detail && (
						<p className="modal-kit-status__detail">{ detail }</p>
					) }
				</div>
				{ action && (
					<div className="modal-kit-status__action">{ action }</div>
				) }
			</div>
			{ children }
		</div>
	);
}

/**
 * The Updates screen's status card.
 *
 * @param {Object}     props          Props.
 * @param {Object}     props.state    Update state.
 * @param {boolean}    props.checking A check is running.
 * @param {boolean}    props.disabled Another request is running.
 * @param {() => void} props.onCheck  Check now.
 * @param {() => void} props.onResume Resume updates.
 * @return {Element} Card.
 */
export default function UpdateStatus( {
	state,
	checking,
	disabled,
	onCheck,
	onResume,
} ) {
	if ( checking ) {
		return (
			<StatusCard
				tone="busy"
				title={ __( 'Checking for updates…', 'modal-kit' ) }
				detail={ __(
					'Asking ModalKitWP.com for the latest versions.',
					'modal-kit'
				) }
			/>
		);
	}

	const status = updateStatus( state );
	const actions = {
		check: (
			<Button
				variant="secondary"
				disabled={ disabled }
				accessibleWhenDisabled
				onClick={ onCheck }
				__next40pxDefaultSize
			>
				{ status.tone === 'ok'
					? __( 'Check now', 'modal-kit' )
					: __( 'Try again', 'modal-kit' ) }
			</Button>
		),
		resume: state.canChange && (
			<Button
				variant="secondary"
				disabled={ disabled }
				accessibleWhenDisabled
				onClick={ onResume }
				__next40pxDefaultSize
			>
				{ __( 'Resume updates', 'modal-kit' ) }
			</Button>
		),
		update: (
			<Button variant="primary" href={ status.url } __next40pxDefaultSize>
				{ __( 'Update now', 'modal-kit' ) }
			</Button>
		),
		license: (
			<Button
				variant="secondary"
				href={ status.url }
				__next40pxDefaultSize
			>
				{ __( 'Go to License', 'modal-kit' ) }
			</Button>
		),
	};

	return (
		<StatusCard
			tone={ status.tone }
			title={ status.title }
			detail={ status.detail }
			action={ actions[ status.kind ] }
		/>
	);
}
