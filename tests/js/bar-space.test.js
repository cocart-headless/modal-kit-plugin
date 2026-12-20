// @vitest-environment jsdom

/**
 * Room for bars: the edge a bar sits on, and the room each edge needs.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';

import {
	edgeOf,
	releaseBarSpace,
	reserveBarSpace,
	roomFor,
} from '../../src/runtime/bar-space';

describe( 'bar space', () => {
	afterEach( () => {
		document.body.innerHTML = '';
		document.documentElement.className = '';
		document.documentElement.removeAttribute( 'style' );
	} );

	it( 'reads the edge from where the panel is', () => {
		window.innerHeight = 800;
		expect( edgeOf( { top: 0, height: 78 } ) ).toBe( 'top' );
		expect( edgeOf( { top: 32, height: 78 } ) ).toBe( 'top' );
		expect( edgeOf( { top: 670, height: 130 } ) ).toBe( 'bottom' );
	} );

	it( 'gives each edge the tallest open bar, rounded up', () => {
		expect( roomFor( [] ) ).toEqual( { top: 0, bottom: 0 } );
		expect(
			roomFor( [
				{ edge: 'top', height: 77.4 },
				{ edge: 'top', height: 40 },
				{ edge: 'bottom', height: 130 },
			] )
		).toEqual( { top: 78, bottom: 130 } );
	} );

	it( 'pads the page while a bar shows, and stops when it closes', () => {
		window.innerHeight = 800;
		document.body.innerHTML =
			'<dialog class="modal-kit modal-kit--bar"><div class="modal-kit__panel"></div></dialog>';
		const dialog = document.querySelector( 'dialog' );
		const panel = dialog.querySelector( '.modal-kit__panel' );
		panel.getBoundingClientRect = () => ( { top: 0, height: 78 } );

		const root = document.documentElement;
		reserveBarSpace( dialog );
		expect( root.classList.contains( 'modal-kit-bar-top' ) ).toBe( true );
		expect( root.style.getPropertyValue( '--modal-kit-bar-top' ) ).toBe(
			'78px'
		);
		expect( root.classList.contains( 'modal-kit-bar-bottom' ) ).toBe(
			false
		);

		releaseBarSpace( dialog );
		expect( root.classList.contains( 'modal-kit-bar-top' ) ).toBe( false );
		expect( root.style.getPropertyValue( '--modal-kit-bar-top' ) ).toBe(
			''
		);
	} );

	describe( 'a bar that scrolls with the page', () => {
		/**
		 * Adds a bar and stands in for the styles the browser would compute.
		 *
		 * @param {Object} styles         Computed styles.
		 * @param {string} styles.body    The body's position.
		 * @param {string} styles.dialog  The bar's position.
		 * @param {number} styles.scrollY How far down the page is.
		 * @param {string} styles.classes More classes for the bar.
		 * @return {HTMLDialogElement} Bar.
		 */
		const addBar = ( {
			body = 'static',
			dialog: position = 'absolute',
			scrollY = 0,
			classes = 'modal-kit--scrolls',
		} = {} ) => {
			window.innerHeight = 800;
			document.body.innerHTML = `<dialog class="modal-kit modal-kit--bar ${ classes }"><div class="modal-kit__panel"></div></dialog>`;
			const dialog = document.querySelector( 'dialog' );
			dialog.querySelector( '.modal-kit__panel' ).getBoundingClientRect =
				() => ( { top: -scrollY, height: 78 } );

			vi.spyOn( window, 'scrollY', 'get' ).mockReturnValue( scrollY );
			vi.spyOn( window, 'scrollBy' ).mockImplementation( () => {} );
			vi.spyOn( window, 'getComputedStyle' ).mockImplementation(
				( element ) =>
					element === document.body
						? {
								position: body,
								paddingBlockStart:
									document.documentElement.style.getPropertyValue(
										'--modal-kit-bar-top'
									) || '0px',
							}
						: { position }
			);

			return dialog;
		};

		afterEach( () => vi.restoreAllMocks() );

		it( 'keeps what the visitor is reading where it is', () => {
			const dialog = addBar( { scrollY: 600 } );

			reserveBarSpace( dialog );
			expect( window.scrollBy ).toHaveBeenLastCalledWith( {
				top: 78,
				behavior: 'instant',
			} );

			releaseBarSpace( dialog );
			expect( window.scrollBy ).toHaveBeenLastCalledWith( {
				top: -78,
				behavior: 'instant',
			} );
		} );

		it( 'waits for a scroll under way to finish', () => {
			vi.useFakeTimers();
			const dialog = addBar( { scrollY: 600 } );

			window.dispatchEvent( new window.Event( 'scroll' ) );
			reserveBarSpace( dialog );
			vi.advanceTimersByTime( 60 );
			window.dispatchEvent( new window.Event( 'scroll' ) );
			vi.advanceTimersByTime( 60 );
			expect( window.scrollBy ).not.toHaveBeenCalled();

			vi.advanceTimersByTime( 200 );
			expect( window.scrollBy ).toHaveBeenCalledExactlyOnceWith( {
				top: 78,
				behavior: 'instant',
			} );
			releaseBarSpace( dialog );
			vi.useRealTimers();
		} );

		it( 'leaves the scroll alone at the top of the page', () => {
			const dialog = addBar();

			reserveBarSpace( dialog );
			releaseBarSpace( dialog );
			expect( window.scrollBy ).not.toHaveBeenCalled();
		} );

		it( 'leaves the scroll alone for a bar that stays on the screen', () => {
			const dialog = addBar( {
				dialog: 'fixed',
				scrollY: 600,
				classes: '',
			} );

			reserveBarSpace( dialog );
			releaseBarSpace( dialog );
			expect( window.scrollBy ).not.toHaveBeenCalled();
		} );

		it( 'starts at the top of a body the theme positions', () => {
			const dialog = addBar( { body: 'relative' } );

			reserveBarSpace( dialog );
			expect( dialog.style.insetBlockStart ).toBe( '0px' );
			releaseBarSpace( dialog );
		} );

		it( 'keeps its place below the admin bar otherwise', () => {
			const dialog = addBar();

			reserveBarSpace( dialog );
			expect( dialog.style.insetBlockStart ).toBe( '' );
			releaseBarSpace( dialog );
		} );
	} );
} );
