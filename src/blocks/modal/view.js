/**
 * Front-end runtime for modals (Interactivity API store `modal-kit`).
 *
 * Each printed <dialog> registers itself on init, starts its automatic
 * triggers, and opens when a link points at it. Opening, closing and focus
 * live in runtime/modals.js; rules that gate automatic triggers plug in
 * through addGate().
 */
import {
	getContext,
	getElement,
	store,
	withSyncEvent,
} from '@wordpress/interactivity';

import {
	addGate,
	allModals,
	closeModal,
	getModal,
	leadOf,
	on,
	openModal,
	registerModal,
	setBreakpoint,
	toggleAutoClose,
} from '../../runtime/modals';
import { deviceFor, evaluate } from '../../runtime/rules';
import { browserFor } from '../../runtime/browser';
import { isWebUrl } from '../../runtime/safe-url';
import {
	currentVisit,
	lastAutoOpen,
	markAutoOpen,
	markSeen,
	nextShows,
	seen,
} from '../../runtime/visitor';
import { bindLinks, openFromArrival } from '../../runtime/links';
import { startTriggers } from '../../runtime/triggers';
import { whenReady } from '../../runtime/wait';
import { whenShown } from '../../runtime/shown';
import { setDebug } from '../../runtime/log';
import { copyText } from '../../runtime/copy';

// The runtime is here: the no-JS :target fallback in style.scss stands down.
document.documentElement.classList.add( 'modal-kit-js' );

// A prerendered page, or one about to reload (LiteSpeed's Guest Mode), isn't
// a page view: the visit and each modal start once the visitor has the page.
let visit = null;
whenShown( () => {
	visit = currentVisit();
} );
const browser = browserFor( window.navigator.userAgent );
let pageAutoOpens = 0;

// State comes from the server (Render::state()); client-side defaults would
// override it, so fallbacks are applied where values are read.
const { state } = store( 'modal-kit', {
	actions: {
		close() {
			closeModal( getElement().ref.closest( 'dialog' ), 'button' );
		},
		// Button actions (ButtonActions.php): close, copy.
		buttonAction: withSyncEvent( ( event ) => {
			const button = getElement().ref;
			const action = button.dataset.modalKitAction;

			if ( action === 'close' ) {
				event.preventDefault();
				closeModal( button.closest( 'dialog' ), 'action' );
			}

			if ( action === 'copy' ) {
				event.preventDefault();
				copyText(
					button,
					button.dataset.modalKitCopy || button.textContent.trim(),
					state.i18n ?? {}
				);
				return;
			}

			// Actions registered by add-ons (e.g. steps in Modal Kit Pro).
			if ( action !== 'close' ) {
				event.preventDefault();
				button.dispatchEvent(
					new window.CustomEvent( 'modal-kit:action', {
						bubbles: true,
						detail: { action, button },
					} )
				);
			}
		} ),
		toggleAutoClose() {
			const button = getElement().ref;
			const paused = toggleAutoClose( button.closest( 'dialog' ) );
			const i18n = state.i18n ?? {};

			button.setAttribute( 'aria-pressed', paused ? 'true' : 'false' );
			button.textContent = paused
				? ( i18n.resume ?? 'Resume' )
				: ( i18n.pause ?? 'Pause' );
		},
		// "Play video" on a click-to-load screen.
		loadVideo: withSyncEvent( ( event ) => {
			event.preventDefault();
			const button = getElement().ref;
			loadVideoModule().then( ( video ) =>
				video.loadFromConsent( button )
			);
		} ),
		// "Play in video lightbox" links. The link stays a real URL.
		playVideo: withSyncEvent( ( event ) => {
			const link = getElement().ref;
			const lightbox = document.getElementById(
				`${ state.prefix ?? 'modal-' }video-lightbox`
			);

			if (
				! lightbox ||
				event.metaKey ||
				event.ctrlKey ||
				event.shiftKey
			) {
				return;
			}

			event.preventDefault();
			loadVideoModule().then( ( video ) => {
				if (
					video.fillLightbox(
						lightbox,
						link.dataset.modalKitVideo,
						link.dataset.modalKitClickToLoad !== '0',
						state.i18n ?? {}
					)
				) {
					openModal( 'video-lightbox', {
						source: 'link',
						trigger: link,
					} );
				} else if ( isWebUrl( link.dataset.modalKitVideo ) ) {
					window.location.href = link.dataset.modalKitVideo;
				}
			} );
		} ),
		// Enter and Space on a Cover that plays a video.
		videoKey: withSyncEvent( ( event ) => {
			if ( event.key === 'Enter' || event.key === ' ' ) {
				event.preventDefault();
				getElement().ref.click();
			}
		} ),
		// Enter and Space on link-styled buttons without an address.
		buttonKey: withSyncEvent( ( event ) => {
			if ( event.key === 'Enter' || event.key === ' ' ) {
				event.preventDefault();
				getElement().ref.click();
			}
		} ),
		onCancel: withSyncEvent( ( event ) => {
			// Esc. Handle it ourselves so the exit animation plays.
			event.preventDefault();

			if ( getContext().esc ) {
				closeModal( getElement().ref, 'esc' );
			}
		} ),
		onClick( event ) {
			const dialog = getElement().ref;

			// The dialog fills the viewport; a click on it, not on the panel,
			// is a click outside.
			if ( event.target === dialog && getContext().outside ) {
				closeModal( dialog, 'outside' );
			}
		},
	},
	callbacks: {
		init() {
			const context = getContext();
			const dialog = getElement().ref;
			const config = JSON.parse( JSON.stringify( context ) );

			// Everything else waits until the visitor has the page.
			whenShown( () => {
				setDebug( state.debug );
				setBreakpoint( state.breakpoint ?? 600 );
				const formats = {
					hash: state.linkHash !== false,
					query: state.linkQuery !== false,
				};

				bindLinks( state.prefix ?? 'modal-', formats );
				registerModal( dialog, config );

				// What a visitor does here is remembered and counted for the
				// modal that was asked for, when this one stands in for it.
				const lead = () => leadOf( getModal( config.slug ) ).config;

				// Any link or button in the modal, other than closing it, is the
				// call to action ("stop after the visitor clicks a button").
				// On the document in the capture phase, beside the link
				// listener, which stops clicks on links to modals.
				document.addEventListener(
					'click',
					( event ) => {
						const target = event.target.closest?.(
							'a[href], button, .wp-block-button__link'
						);

						if (
							! target ||
							! dialog.contains( target ) ||
							target.closest( '.modal-kit__close' ) ||
							target.dataset.modalKitAction === 'close'
						) {
							return;
						}

						if ( state.remember !== false ) {
							markSeen( lead().slug, { cta: true } );
						}

						// Usage counts: one click per showing.
						const showing = showings.get( config.slug );

						if ( showing && ! showing.clicked ) {
							showing.clicked = true;
							countUsage( 'click', lead() );
						}
					},
					true
				);

				// Add-ons open modals for their own triggers (e.g. "Added to
				// cart"); rules apply unless the source is a link.
				dialog.addEventListener(
					'modal-kit:request-open',
					( event ) => {
						openModal( config.slug, {
							source: event.detail?.source ?? 'add-on',
							trigger: event.detail?.trigger ?? null,
						} );
					}
				);

				// Add-ons ask for "never again" (e.g. after a form is sent).
				dialog.addEventListener( 'modal-kit:suppress', () => {
					if ( state.remember !== false ) {
						markSeen( lead().slug, { never: true } );
					}
				} );

				openFromArrival(
					config.slug,
					state.prefix ?? 'modal-',
					formats
				);

				// Add-ons may hold the triggers back to set the modal up first
				// (data-modal-kit-wait), then adjust them on modal-kit:configure
				// (Pro: an A/B variant's own trigger and delay).
				whenReady( dialog, () => {
					dialog.dispatchEvent(
						new window.CustomEvent( 'modal-kit:configure', {
							detail: { slug: config.slug, config },
						} )
					);

					// An inline modal without triggers shows as soon as the page
					// loads.
					const triggers =
						config.layout === 'inline' && ! config.triggers?.length
							? [ { type: 'load', delay: 0 } ]
							: config.triggers;

					// Usage counts: an automatic trigger waits on this page.
					if (
						triggers?.length &&
						config.targeted !== false &&
						! config.hidden
					) {
						countUsage( 'armed', config );
					}

					startTriggers( triggers, ( type ) =>
						openModal( config.slug, { source: type } )
					);
				} );

				// Add-ons that open a modal themselves (Pro: the age gate) wait
				// for this: from now on it answers modal-kit:request-open.
				dialog.setAttribute( 'data-modal-kit-ready', '' );
				dialog.dispatchEvent(
					new window.CustomEvent( 'modal-kit:ready', {
						bubbles: true,
						detail: { slug: config.slug },
					} )
				);
			} );
		},
	},
} );

// Add-ons hold a modal back with data-modal-kit-hold="reason", on the dialog
// (e.g. Pro's "only when the cart is empty") or on a marker inside it, so
// several add-ons can hold the same modal without clearing each other.
addGate( ( entry ) => {
	const hold = entry.dialog.hasAttribute( 'data-modal-kit-hold' )
		? entry.dialog
		: entry.dialog.querySelector( '[data-modal-kit-hold]' );

	return hold
		? hold.getAttribute( 'data-modal-kit-hold' ) || 'held by an add-on'
		: true;
} );

/**
 * Whether a modal shows alongside others. One that covers the page never
 * does, even when it stands in for one that can.
 *
 * @param {Object} entry Registry entry.
 * @return {boolean} Concurrent.
 */
function isConcurrent( entry ) {
	const instead = getModal( entry.dialog.dataset.modalKitInstead );

	return !! entry.config.concurrent && ! instead?.config.modal;
}

// Rules (frequency, schedule, devices, page views, site limits). An admin
// preview (?modal=preview) bypasses them.
addGate( ( entry ) =>
	state.preview
		? true
		: evaluate( {
				rules: entry.config.rules ?? {},
				version: entry.config.version,
				targeted: entry.config.targeted !== false,
				hidden: !! entry.config.hidden,
				seen: seen( entry.config.slug ),
				visit,
				site: {
					autoOpenLimit: state.autoOpenLimit ?? 1,
					cooldown: state.cooldown ?? 20,
					remember: state.remember !== false,
					breakpoint: state.breakpoint ?? 600,
				},
				pageAutoOpens,
				lastAutoOpen: lastAutoOpen(),
				now: Date.now(),
				viewportWidth: window.innerWidth,
				browser,
				concurrent: isConcurrent( entry ),
			} )
);

on( 'open', ( shown, { source } ) => {
	const entry = leadOf( shown );

	// A modal that shows alongside others doesn't use up the page's limit.
	if ( source !== 'link' && ! isConcurrent( entry ) ) {
		pageAutoOpens++;
		markAutoOpen();
	}

	if ( state.remember !== false ) {
		markSeen( entry.config.slug, {
			at: Date.now(),
			version: entry.config.version,
			visit: visit.id,
			shows: nextShows(
				seen( entry.config.slug ),
				entry.config.version,
				source !== 'link'
			),
		} );
	}
} );

// "Wait N days" counts from when the visitor closed it.
on( 'close', ( entry ) => {
	if ( state.remember !== false ) {
		markSeen( leadOf( entry ).config.slug, { at: Date.now() } );
	}
} );

// Usage counts (Settings → Dashboard): loaded only when the page sends them.
let usageModule = null;
const showings = new Map();

/**
 * Counts one event for a modal. The event is also announced on the
 * document as `modal-kit:usage`, for an add-on that does the counting
 * itself (the page then has no endpoint of its own).
 *
 * @param {string} type   armed, shown, click or quick_close.
 * @param {Object} config Modal context.
 */
function countUsage( type, config ) {
	if ( ! ( config.id > 0 ) ) {
		return;
	}

	const event = {
		type,
		modal: config.id,
		device: deviceFor( window.innerWidth, state.breakpoint ?? 600 ),
	};

	document.dispatchEvent(
		new window.CustomEvent( 'modal-kit:usage', { detail: { ...event } } )
	);

	if ( ! state.usage ) {
		return;
	}

	usageModule ??= import(
		/* webpackChunkName: "stats" */ '../../runtime/stats'
	).then( ( stats ) => {
		stats.start( state.usage );
		return stats;
	} );

	usageModule.then( ( stats ) => stats.count( event ) ).catch( () => {} );
}

on( 'open', ( entry ) => {
	showings.set( entry.config.slug, { at: Date.now(), clicked: false } );
	countUsage( 'shown', leadOf( entry ).config );
} );

// Closed within 3 seconds without a click.
on( 'close', ( entry ) => {
	const showing = showings.get( entry.config.slug );
	showings.delete( entry.config.slug );

	if ( showing && ! showing.clicked && Date.now() - showing.at < 3000 ) {
		countUsage( 'quick_close', leadOf( entry ).config );
	}
} );

// The theme button check: loaded only for people who see the Dashboard,
// when a modal with a fixed style opens.
let clashModule = null;

on( 'open', ( entry ) => {
	if (
		! state.clash?.url ||
		! ( entry.config.id > 0 ) ||
		! entry.dialog.classList.contains( 'mk-style' )
	) {
		return;
	}

	clashModule ??= import(
		/* webpackChunkName: "clash" */ '../../runtime/clash'
	);
	clashModule
		.then( ( clash ) => clash.check( entry, state.clash ) )
		.catch( () => {} );
} );

// Video: loaded only for modals that have it.
let videoModule = null;
function loadVideoModule() {
	videoModule ??= import(
		/* webpackChunkName: "video" */ '../../runtime/video'
	);
	return videoModule;
}

on( 'open', ( entry ) => {
	if ( entry.config.video ) {
		loadVideoModule().then( ( video ) => video.onOpen( entry ) );
	}
} );

on( 'close', ( entry ) => {
	if ( entry.config.video ) {
		loadVideoModule().then( ( video ) => video.onClose( entry ) );
	}
} );

// Automatic triggers never interrupt a modal that is already open.
addGate( ( entry ) =>
	allModals().some(
		( other ) => other !== entry && other.dialog.open && other.config.modal
	)
		? 'another modal is open'
		: true
);
