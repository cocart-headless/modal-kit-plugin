/**
 * Modal Kit in WordPress's command palette (Ctrl/⌘+K): add a modal, open
 * the Dashboard, pause or resume every modal, edit a modal by name, show
 * the guide, open Settings. Each command is there only for people allowed
 * to do what it does.
 */
import apiFetch from '@wordpress/api-fetch';
import { useCommand, useCommandLoader } from '@wordpress/commands';
import { dispatch } from '@wordpress/data';
import domReady from '@wordpress/dom-ready';
import { createRoot, useEffect, useMemo, useState } from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';
import { addQueryArgs } from '@wordpress/url';
import {
	cog,
	pencil,
	help,
	plus,
	postList,
	pause as pauseIcon,
	reset,
} from '@wordpress/icons';

import { PauseDialog, resumeAll } from '../admin/pause';
import { SHOW_EVENT } from '../editor/guide/start';
import './style.scss';

const config = window.modalKitCommands ?? { can: {}, urls: {} };
const PAUSED_NOTICE = 'modal-kit-paused';

/**
 * Tells the person what happened: a snackbar where the page has one (the
 * editors), else a reload so every banner and switch shows the new state.
 *
 * @param {string} message Message.
 */
function done( message ) {
	if ( config.modalEditor || window.wp?.editPost || window.wp?.editSite ) {
		dispatch( 'core/notices' ).createNotice( 'info', message, {
			type: 'snackbar',
		} );
		return;
	}

	// Modal Kit's own screens draw the state; elsewhere only the admin bar
	// shows it, and pause/index.js already updated that.
	if ( config.modalScreen ) {
		window.location.reload();
	}
}

/**
 * Edit modal: {title}, searched as the person types.
 *
 * @param {Object} props        Loader props.
 * @param {string} props.search What was typed.
 * @return {{ commands: Object[], isLoading: boolean }} Commands.
 */
function useModalSearch( { search } ) {
	const [ found, setFound ] = useState( [] );
	const [ isLoading, setLoading ] = useState( false );

	useEffect( () => {
		let current = true;

		setLoading( true );
		apiFetch( {
			path: addQueryArgs( '/wp/v2/mk_modal', {
				search,
				per_page: 10,
				status: 'publish,future,draft,pending,private',
				context: 'edit',
				_fields: 'id,title,status',
			} ),
		} )
			.then( ( items ) => current && setFound( items ) )
			.catch( () => current && setFound( [] ) )
			.finally( () => current && setLoading( false ) );

		return () => {
			current = false;
		};
	}, [ search ] );

	const commands = useMemo(
		() =>
			found.map( ( item ) => {
				const title =
					item.title?.raw || item.title?.rendered || `#${ item.id }`;

				return {
					name: `modal-kit/edit-${ item.id }`,
					label: sprintf(
						/* translators: %s: modal title. */
						__( 'Edit modal: %s', 'modal-kit' ),
						title
					),
					searchLabel: title,
					icon: pencil,
					callback: ( { close } ) => {
						close();
						document.location.href = config.urls.edit + item.id;
					},
				};
			} ),
		[ found ]
	);

	return { commands, isLoading };
}

/**
 * Registers the commands; draws the pause confirmation when asked for.
 *
 * @return {Element|null} Pause confirmation.
 */
function Commands() {
	const { can, urls } = config;
	const [ paused, setPaused ] = useState( !! config.paused );
	const [ asking, setAsking ] = useState( null );

	useEffect( () => {
		const update = ( event ) => setPaused( !! event.detail?.paused );

		window.addEventListener( 'modal-kit-pause', update );

		return () => window.removeEventListener( 'modal-kit-pause', update );
	}, [] );

	// A modal's editor is full screen, with no admin bar: say so there.
	useEffect( () => {
		if ( ! config.modalEditor ) {
			return;
		}

		const notices = dispatch( 'core/notices' );

		if ( ! paused ) {
			notices.removeNotice( PAUSED_NOTICE );
			return;
		}

		notices.createNotice(
			'warning',
			__(
				'All modals are paused, so visitors see none of them. Previews still work.',
				'modal-kit'
			),
			{
				id: PAUSED_NOTICE,
				isDismissible: true,
				actions: can.pause
					? [
							{
								label: __( 'Resume all now', 'modal-kit' ),
								onClick: async () => {
									try {
										await resumeAll();
										done(
											__(
												'Modals are showing again.',
												'modal-kit'
											)
										);
									} catch ( error ) {
										notices.createNotice(
											'error',
											error.message,
											{ type: 'snackbar' }
										);
									}
								},
							},
						]
					: [],
			}
		);
	}, [ paused ] ); // eslint-disable-line react-hooks/exhaustive-deps

	const go =
		( url ) =>
		( { close } ) => {
			close();
			document.location.href = url;
		};

	useCommand( {
		name: 'modal-kit/add',
		label: __( 'Modal Kit: Add new modal', 'modal-kit' ),
		icon: plus,
		callback: go( urls.add ),
		disabled: ! can.create,
	} );

	useCommand( {
		name: 'modal-kit/dashboard',
		label: __( 'Modal Kit: Open Dashboard', 'modal-kit' ),
		icon: postList,
		callback: go( urls.dashboard ),
		disabled: ! can.view,
	} );

	useCommand( {
		name: 'modal-kit/pause',
		label: paused
			? __( 'Modal Kit: Resume all modals', 'modal-kit' )
			: __( 'Modal Kit: Pause all modals', 'modal-kit' ),
		icon: paused ? reset : pauseIcon,
		disabled: ! can.pause,
		callback: async ( { close } ) => {
			close();

			if ( ! paused ) {
				// The confirmation needs the live count and the resume times.
				try {
					setAsking(
						await apiFetch( { path: '/modal-kit/v1/pause' } )
					);
				} catch {
					setAsking( { live: 0, choices: [] } );
				}

				return;
			}

			try {
				await resumeAll();
				done( __( 'Modals are showing again.', 'modal-kit' ) );
			} catch ( error ) {
				dispatch( 'core/notices' ).createNotice(
					'error',
					error.message,
					{ type: 'snackbar' }
				);
			}
		},
	} );

	useCommand( {
		name: 'modal-kit/guide',
		label: __( 'Modal Kit: Show the guide', 'modal-kit' ),
		icon: help,
		disabled: ! ( can.view || ( config.modalEditor && can.edit ) ),
		callback: ( { close } ) => {
			close();

			// The editor guide in a modal's editor, the Dashboard guide
			// on the Dashboard, else the Dashboard with its guide open.
			if (
				config.modalEditor ||
				document.getElementById( 'modal-kit-dashboard' )
			) {
				window.dispatchEvent( new window.CustomEvent( SHOW_EVENT ) );
			} else {
				document.location.href = urls.guide;
			}
		},
	} );

	useCommand( {
		name: 'modal-kit/settings',
		label: __( 'Modal Kit: Settings', 'modal-kit' ),
		icon: cog,
		callback: go( urls.settings ),
		disabled: ! can.settings,
	} );

	useCommandLoader( {
		name: 'modal-kit/edit-modal',
		hook: useModalSearch,
		disabled: ! can.edit,
	} );

	return asking ? (
		<PauseDialog
			state={ asking }
			onClose={ () => setAsking( null ) }
			onDone={ () => done( __( 'All modals are paused.', 'modal-kit' ) ) }
		/>
	) : null;
}

domReady( () => {
	const root = document.createElement( 'div' );

	root.id = 'modal-kit-commands';
	document.body.appendChild( root );
	createRoot( root ).render( <Commands /> );
} );
