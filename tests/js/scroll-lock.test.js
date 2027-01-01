// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { lockScroll, unlockScroll } from '../../src/runtime/scroll-lock';

const locked = () =>
	document.documentElement.classList.contains( 'modal-kit-locked' );
const scroll = () => window.dispatchEvent( new window.Event( 'scroll' ) );

// Each test starts later than the last, on a page that's still.
let start = 0;

describe( 'scroll lock', () => {
	beforeEach( () => {
		vi.useFakeTimers();
		vi.setSystemTime( 0 );
		start += 5000;
		vi.advanceTimersByTime( start );
	} );

	afterEach( () => {
		unlockScroll();
		vi.useRealTimers();
	} );

	it( 'locks a still page at once', () => {
		lockScroll();
		expect( locked() ).toBe( true );
	} );

	it( 'waits for a page gliding to a link to stop', () => {
		scroll();
		scroll();
		lockScroll();
		expect( locked() ).toBe( false );
		vi.advanceTimersByTime( 200 );
		expect( locked() ).toBe( true );
	} );

	it( 'locks at once after a single jump', () => {
		scroll();
		lockScroll();
		expect( locked() ).toBe( true );
	} );

	it.each( [
		[ 'a section', '<h2 id="there"></h2>', false ],
		[ 'a modal', '<dialog id="there"></dialog>', true ],
	] )(
		'tells a first step towards a section from a jump: a link to %s',
		( name, html, expected ) => {
			document.body.innerHTML = html;
			const target = vi
				.spyOn( document, 'querySelector' )
				.mockReturnValue( document.getElementById( 'there' ) );
			window.dispatchEvent( new window.Event( 'hashchange' ) );
			target.mockRestore();
			scroll();
			lockScroll();
			expect( locked() ).toBe( expected );
		}
	);

	it.each( [ 'wheel', 'touchmove' ] )(
		'locks at once while the page is moved by hand (%s)',
		( type ) => {
			window.dispatchEvent( new window.Event( type ) );
			scroll();
			scroll();
			lockScroll();
			expect( locked() ).toBe( true );
		}
	);

	it( 'waits when a link is clicked just after scrolling by hand', () => {
		window.dispatchEvent( new window.Event( 'wheel' ) );
		scroll();
		window.dispatchEvent( new window.Event( 'click' ) );
		scroll();
		scroll();
		lockScroll();
		expect( locked() ).toBe( false );
	} );

	it( 'locks after a second if the page keeps moving', () => {
		const moving = setInterval( scroll, 16 );
		scroll();
		scroll();
		lockScroll();
		vi.advanceTimersByTime( 800 );
		expect( locked() ).toBe( false );
		vi.advanceTimersByTime( 400 );
		expect( locked() ).toBe( true );
		clearInterval( moving );
	} );

	it( 'drops a waiting lock when the modal closes', () => {
		scroll();
		scroll();
		lockScroll();
		unlockScroll();
		vi.advanceTimersByTime( 2000 );
		expect( locked() ).toBe( false );
	} );
} );
