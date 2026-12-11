/**
 * Pause all: the state, the confirmation, the banner and the switch. The
 * Dashboard, Settings → Tools and the command palette each bundle a copy;
 * they keep each other (and the admin bar) up to date with a window event.
 * Each bundle's own stylesheet pulls in ./style.scss.
 */
import { speak } from '@wordpress/a11y';
import apiFetch from '@wordpress/api-fetch';
import {
	Button,
	FormToggle,
	Modal,
	Notice,
	RadioControl,
	SelectControl,
	TextControl,
} from '@wordpress/components';
import { useEffect, useId, useState } from '@wordpress/element';
import { __ } from '@wordpress/i18n';

import { defaultChoice, pauseText, shortLine } from './words';

const EVENT = 'modal-kit-pause';
const PATH = '/modal-kit/v1/pause';

/**
 * Shows or hides "Modals paused" in the admin bar.
 *
 * @param {boolean} paused Whether modals are paused.
 */
export function syncAdminBar( paused ) {
	document
		.getElementById( 'wp-admin-bar-modal-kit-paused' )
		?.classList.toggle( 'is-off', ! paused );
}

/**
 * Tells every copy on the page about a new state.
 *
 * @param {Object} state Pause state from the REST route.
 */
export function broadcast( state ) {
	syncAdminBar( state.paused );
	window.dispatchEvent( new window.CustomEvent( EVENT, { detail: state } ) );
}

/**
 * Pauses.
 *
 * @param {{reason: string, resumeAt: number}} args What to send.
 * @return {Promise<Object>} New state.
 */
export async function pauseAll( args ) {
	const state = await apiFetch( { path: PATH, method: 'POST', data: args } );

	broadcast( state );
	speak( __( 'All modals are paused.', 'modal-kit' ) );

	return state;
}

/**
 * Resumes.
 *
 * @return {Promise<Object>} New state.
 */
export async function resumeAll() {
	const state = await apiFetch( { path: PATH, method: 'DELETE' } );

	broadcast( state );
	speak( __( 'Modals are showing again.', 'modal-kit' ) );

	return state;
}

/**
 * The pause state, kept in step with every other copy on the page.
 *
 * @param {Object} initial State printed with the page.
 * @return {[Object, (state: Object) => void]} State and a setter.
 */
export function usePauseState( initial ) {
	const [ state, setState ] = useState( initial );

	useEffect( () => {
		const update = ( event ) => setState( event.detail );

		window.addEventListener( EVENT, update );

		return () => window.removeEventListener( EVENT, update );
	}, [] );

	return [ state, setState ];
}

/**
 * The confirmation: a reason and when to resume. A sheet on phones.
 *
 * @param {Object}                  props          Props.
 * @param {Object}                  props.state    Pause state (live count, resume times).
 * @param {() => void}              props.onClose  Closes without pausing.
 * @param {(state: Object) => void} [props.onDone] After pausing.
 * @return {Element} Dialog.
 */
export function PauseDialog( { state, onClose, onDone } ) {
	const choices = state.choices ?? [];
	const [ reason, setReason ] = useState( '' );
	const [ when, setWhen ] = useState( choices.length ? 'auto' : 'manual' );
	const [ at, setAt ] = useState( () => defaultChoice( choices ) );
	const [ busy, setBusy ] = useState( false );
	const [ error, setError ] = useState( '' );
	const selectId = useId();

	const submit = async ( event ) => {
		event.preventDefault();
		setBusy( true );
		setError( '' );

		try {
			const next = await pauseAll( {
				reason,
				resumeAt: when === 'auto' ? Number( at ) : 0,
			} );

			onDone?.( next );
			onClose();
		} catch ( failure ) {
			setError(
				failure?.message ||
					__( 'Modals couldn’t be paused. Try again.', 'modal-kit' )
			);
			setBusy( false );
		}
	};

	return (
		<Modal
			title={ __( 'Pause all modals?', 'modal-kit' ) }
			onRequestClose={ onClose }
			className="modal-kit-pause-dialog"
			size="medium"
		>
			<form onSubmit={ submit }>
				<p>{ pauseText( state.live ?? 0 ) }</p>
				{ error && (
					<Notice status="error" isDismissible={ false }>
						{ error }
					</Notice>
				) }
				<TextControl
					__next40pxDefaultSize
					__nextHasNoMarginBottom
					label={ __( 'Reason (optional)', 'modal-kit' ) }
					help={ __(
						'Shown to your team in the banner.',
						'modal-kit'
					) }
					value={ reason }
					maxLength={ 200 }
					onChange={ setReason }
				/>
				<div className="modal-kit-pause-dialog__resume">
					<RadioControl
						label={ __( 'Resume', 'modal-kit' ) }
						selected={ when }
						options={ [
							{
								value: 'manual',
								label: __(
									'When I turn them back on',
									'modal-kit'
								),
							},
							...( choices.length
								? [
										{
											value: 'auto',
											label: __(
												'Automatically at a set time',
												'modal-kit'
											),
										},
									]
								: [] ),
						] }
						onChange={ setWhen }
					/>
					{ choices.length > 0 && when === 'auto' && (
						<SelectControl
							__next40pxDefaultSize
							__nextHasNoMarginBottom
							id={ selectId }
							className="modal-kit-pause-dialog__time"
							label={ __( 'Resume at', 'modal-kit' ) }
							value={ String( at ) }
							options={ choices.map( ( choice ) => ( {
								value: String( choice.at ),
								label: choice.label,
							} ) ) }
							onChange={ ( value ) => setAt( Number( value ) ) }
						/>
					) }
				</div>
				<div className="modal-kit-pause-dialog__actions">
					<Button
						variant="tertiary"
						onClick={ onClose }
						__next40pxDefaultSize
					>
						{ __( 'Cancel', 'modal-kit' ) }
					</Button>
					<Button
						variant="primary"
						isDestructive
						type="submit"
						isBusy={ busy }
						disabled={ busy }
						accessibleWhenDisabled
						__next40pxDefaultSize
					>
						{ __( 'Pause all modals', 'modal-kit' ) }
					</Button>
				</div>
			</form>
		</Modal>
	);
}

/**
 * "All modals are paused", with who, when, why and Resume all now.
 *
 * @param {Object}                  props            Props.
 * @param {Object}                  props.state      Pause state.
 * @param {(state: Object) => void} [props.onChange] After resuming.
 * @return {Element|null} Banner.
 */
export function PauseBanner( { state, onChange } ) {
	const [ busy, setBusy ] = useState( false );
	const [ error, setError ] = useState( '' );

	if ( ! state?.paused ) {
		return null;
	}

	const resume = async () => {
		setBusy( true );
		setError( '' );

		try {
			onChange?.( await resumeAll() );
		} catch ( failure ) {
			setError(
				failure?.message ||
					__( 'Modals couldn’t be resumed. Try again.', 'modal-kit' )
			);
		}

		setBusy( false );
	};

	return (
		<div
			className="modal-kit-paused-banner"
			role="region"
			aria-label={ __( 'Modals paused', 'modal-kit' ) }
		>
			<span
				className="modal-kit-paused-banner__icon"
				aria-hidden="true"
			/>
			<div className="modal-kit-paused-banner__text">
				<p className="modal-kit-paused-banner__title">
					{ __( 'All modals are paused', 'modal-kit' ) }
				</p>
				<p className="modal-kit-paused-banner__long">
					{ state.sentence }
				</p>
				<p className="modal-kit-paused-banner__short">
					{ shortLine( state ) }
				</p>
				{ error && (
					<p className="modal-kit-paused-banner__error" role="alert">
						{ error }
					</p>
				) }
			</div>
			{ state.canPause && (
				<Button
					variant="primary"
					onClick={ resume }
					isBusy={ busy }
					disabled={ busy }
					accessibleWhenDisabled
					__next40pxDefaultSize
				>
					{ __( 'Resume all now', 'modal-kit' ) }
				</Button>
			) }
		</div>
	);
}

/**
 * The switch next to Screen Options: on while modals run. Turning it off
 * asks first; turning it on resumes straight away.
 *
 * @param {Object}                  props            Props.
 * @param {Object}                  props.state      Pause state.
 * @param {(state: Object) => void} [props.onChange] After a change.
 * @return {Element|null} Switch.
 */
export function PauseToggle( { state, onChange } ) {
	const [ asking, setAsking ] = useState( false );
	const [ busy, setBusy ] = useState( false );
	const id = useId();

	if ( ! state?.canPause ) {
		return null;
	}

	const toggle = async () => {
		if ( ! state.paused ) {
			setAsking( true );
			return;
		}

		setBusy( true );

		try {
			onChange?.( await resumeAll() );
		} catch {
			speak(
				__( 'Modals couldn’t be resumed. Try again.', 'modal-kit' ),
				'assertive'
			);
		}

		setBusy( false );
	};

	return (
		<span className="modal-kit-pause-toggle">
			<FormToggle
				id={ id }
				checked={ ! state.paused }
				disabled={ busy }
				onChange={ toggle }
			/>
			<label htmlFor={ id }>
				{ state.paused
					? __( 'Modals paused', 'modal-kit' )
					: __( 'Modals on', 'modal-kit' ) }
			</label>
			{ asking && (
				<PauseDialog
					state={ state }
					onClose={ () => setAsking( false ) }
					onDone={ onChange }
				/>
			) }
		</span>
	);
}
