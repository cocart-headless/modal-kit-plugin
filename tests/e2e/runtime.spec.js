/**
 * Front-end runtime: links, every automatic trigger,
 * closing, focus, scroll lock and the no-JS :target fallback.
 */
const { test, expect } = require( '@wordpress/e2e-test-utils-playwright' );
const { devices } = require( '@playwright/test' );
const {
	createModal,
	deleteAllModals,
	freshStorage,
} = require( './utils/modals' );

const filler = Array.from(
	{ length: 40 },
	( _, i ) =>
		`<!-- wp:paragraph --><p>Paragraph ${
			i + 1
		}. Notebooks, pens and essays for people who still think on paper.</p><!-- /wp:paragraph -->`
).join( '\n' );

const PAGE_CONTENT = `<!-- wp:paragraph --><p><a href="#modal-runtime">Open the modal</a> · <a href="?modal=runtime">Open with a query link</a></p><!-- /wp:paragraph -->
${ filler }
<!-- wp:group {"anchor":"workshops","layout":{"type":"constrained"}} -->
<div class="wp-block-group" id="workshops"><!-- wp:paragraph --><p>Workshops</p><!-- /wp:paragraph --></div>
<!-- /wp:group -->
${ filler }`;

let pageUrl;

/**
 * Opens the test page.
 *
 * @param {Object} page   Playwright page.
 * @param {string} [tail] Query or hash to append.
 */
async function visit( page, tail = '' ) {
	await page.goto( pageUrl + tail );
	await page.waitForFunction( () =>
		document.documentElement.classList.contains( 'modal-kit-js' )
	);
}

/**
 * Scrolls the page: with the wheel, or by script where a phone has no wheel to
 * emulate (tests/browsers).
 *
 * @param {Object} page Playwright page.
 * @param {number} by   Pixels.
 */
const scrollPage = ( page, by ) =>
	page.mouse
		.wheel( 0, by )
		.catch( () => page.evaluate( ( y ) => window.scrollBy( 0, y ), by ) );

test.describe( 'Runtime', () => {
	test.beforeAll( async ( { requestUtils } ) => {
		await deleteAllModals( requestUtils );
		const created = await requestUtils.createPage( {
			title: 'Runtime test',
			status: 'publish',
			content: PAGE_CONTENT,
		} );
		pageUrl = new URL( created.link ).pathname;
	} );

	test.beforeEach( async ( { page } ) => {
		await freshStorage( page );
	} );

	test.afterEach( async ( { requestUtils } ) => {
		await deleteAllModals( requestUtils );
	} );

	test.afterAll( async ( { requestUtils } ) => {
		await requestUtils.deleteAllPages();
	} );

	test( 'a link opens the modal, focuses its heading, Esc closes and focus returns', async ( {
		page,
		requestUtils,
	} ) => {
		await createModal( requestUtils, { slug: 'runtime' } );
		await visit( page );

		const dialog = page.locator( '#modal-runtime' );
		const link = page.getByRole( 'link', { name: 'Open the modal' } );

		await expect( dialog ).toBeHidden();
		await link.click();
		await expect( dialog ).toBeVisible();
		await expect(
			dialog.getByRole( 'heading', { name: /20% off/ } )
		).toBeFocused();
		await expect( page.locator( 'html' ) ).toHaveClass(
			/modal-kit-locked/
		);

		// The page behind is inert (native modal dialog).
		expect(
			await page.evaluate( () =>
				document.querySelector( '#modal-runtime' ).matches( ':modal' )
			)
		).toBe( true );

		await page.keyboard.press( 'Escape' );
		await expect( dialog ).toBeHidden();
		await expect( link ).toBeFocused();
		await expect( page.locator( 'html' ) ).not.toHaveClass(
			/modal-kit-locked/
		);
		expect( page.url() ).not.toContain( '#modal-runtime' );
	} );

	test( 'the close button and a click outside close it', async ( {
		page,
		requestUtils,
	} ) => {
		await createModal( requestUtils, { slug: 'runtime' } );
		await visit( page );
		const dialog = page.locator( '#modal-runtime' );

		await page.getByRole( 'link', { name: 'Open the modal' } ).click();
		await dialog.getByRole( 'button', { name: 'Close' } ).click();
		await expect( dialog ).toBeHidden();

		await page
			.getByRole( 'link', { name: 'Open with a query link' } )
			.click();
		await expect( dialog ).toBeVisible();
		await page.mouse.click( 5, 400 );
		await expect( dialog ).toBeHidden();
	} );

	test( 'Esc and click outside can be turned off', async ( {
		page,
		requestUtils,
	} ) => {
		await createModal( requestUtils, {
			slug: 'runtime',
			attributes: {
				closeOptions: {
					button: true,
					esc: false,
					outside: false,
					visibleLabel: false,
				},
			},
		} );
		await visit( page );
		const dialog = page.locator( '#modal-runtime' );

		await page.getByRole( 'link', { name: 'Open the modal' } ).click();
		await page.keyboard.press( 'Escape' );
		await page.mouse.click( 5, 400 );
		await page.waitForTimeout( 400 );
		await expect( dialog ).toBeVisible();
	} );

	test( 'arriving with the hash or ?modal= opens it', async ( {
		page,
		requestUtils,
	} ) => {
		await createModal( requestUtils, { slug: 'runtime' } );
		const dialog = page.locator( '#modal-runtime' );

		await visit( page, '#modal-runtime' );
		await expect( dialog ).toBeVisible();

		await visit( page, '?modal=runtime' );
		await expect( dialog ).toBeVisible();
	} );

	test( 'page load + delay', async ( { page, requestUtils } ) => {
		await createModal( requestUtils, {
			slug: 'runtime',
			meta: { triggers: [ { type: 'load', delay: 1 } ] },
		} );
		await visit( page );
		const dialog = page.locator( '#modal-runtime' );

		await expect( dialog ).toBeHidden();
		await expect( dialog ).toBeVisible( { timeout: 3000 } );
	} );

	test( 'scroll depth', async ( { page, requestUtils } ) => {
		await createModal( requestUtils, {
			slug: 'runtime',
			meta: { triggers: [ { type: 'scroll', percent: 50 } ] },
		} );
		await visit( page );
		const dialog = page.locator( '#modal-runtime' );

		await scrollPage( page, 300 );
		await page.waitForTimeout( 300 );
		await expect( dialog ).toBeHidden();

		await page.evaluate( () =>
			window.scrollTo( 0, document.documentElement.scrollHeight * 0.7 )
		);
		await expect( dialog ).toBeVisible();
	} );

	test( 'leaving the page on desktop', async ( {
		page,
		requestUtils,
		isMobile,
	} ) => {
		test.skip( isMobile, 'Phones have no pointer to leave with.' );

		await createModal( requestUtils, {
			slug: 'runtime',
			meta: { triggers: [ { type: 'exit' } ] },
		} );
		await visit( page );
		const dialog = page.locator( '#modal-runtime' );

		await page.mouse.move( 600, 300 );
		await expect( dialog ).toBeHidden();

		// The trigger's script loads after the page is ready, and an event
		// sent before that is lost, so keep sending it.
		await expect( async () => {
			await page.evaluate( () =>
				document.documentElement.dispatchEvent(
					new window.MouseEvent( 'mouseout', {
						bubbles: true,
						clientX: 600,
						clientY: -2,
						relatedTarget: null,
					} )
				)
			);
			await expect( dialog ).toBeVisible( { timeout: 500 } );
		} ).toPass();
	} );

	test( 'leaving the page on touch falls back to a fast scroll up', async ( {
		browser,
		requestUtils,
	} ) => {
		await createModal( requestUtils, {
			slug: 'runtime',
			meta: { triggers: [ { type: 'exit', touch: 'scroll-up' } ] },
		} );
		const context = await browser.newContext( {
			...devices[ 'Pixel 7' ],
			baseURL: process.env.WP_BASE_URL,
		} );
		const page = await context.newPage();
		await visit( page );
		const dialog = page.locator( '#modal-runtime' );

		await page.evaluate( () => window.scrollTo( 0, 3000 ) );
		await page.waitForTimeout( 500 );
		await expect( dialog ).toBeHidden();

		await page.evaluate( () => window.scrollTo( 0, 1500 ) );
		await expect( dialog ).toBeVisible();
		await context.close();
	} );

	test( 'time on site counts across pages', async ( {
		page,
		requestUtils,
	} ) => {
		await createModal( requestUtils, {
			slug: 'runtime',
			meta: { triggers: [ { type: 'time', delay: 3 } ] },
		} );
		await visit( page );
		await page.evaluate( () => window.localStorage.clear() );
		await visit( page );
		const dialog = page.locator( '#modal-runtime' );

		await page.waitForTimeout( 1800 );
		await expect( dialog ).toBeHidden();

		// A new page view continues the same visit.
		await visit( page );
		await expect( dialog ).toBeVisible( { timeout: 2500 } );
	} );

	test( 'inactivity', async ( { page, requestUtils } ) => {
		await createModal( requestUtils, {
			slug: 'runtime',
			meta: { triggers: [ { type: 'inactivity', delay: 2 } ] },
		} );
		await visit( page );
		const dialog = page.locator( '#modal-runtime' );

		// Activity keeps resetting the timer.
		for ( let i = 0; i < 3; i++ ) {
			await page.waitForTimeout( 1000 );
			await scrollPage( page, 50 );
		}
		await expect( dialog ).toBeHidden();

		await expect( dialog ).toBeVisible( { timeout: 3500 } );
	} );

	test( 'URL hash or query', async ( { page, requestUtils } ) => {
		await createModal( requestUtils, {
			slug: 'runtime',
			meta: {
				triggers: [ { type: 'url', value: 'utm_campaign=autumn' } ],
			},
		} );
		const dialog = page.locator( '#modal-runtime' );

		await visit( page, '?utm_campaign=spring' );
		await page.waitForTimeout( 500 );
		await expect( dialog ).toBeHidden();

		await visit( page, '?utm_campaign=autumn' );
		await expect( dialog ).toBeVisible();
	} );

	test( 'element in view', async ( { page, requestUtils } ) => {
		await createModal( requestUtils, {
			slug: 'runtime',
			meta: { triggers: [ { type: 'element', anchor: 'workshops' } ] },
		} );
		await visit( page );
		const dialog = page.locator( '#modal-runtime' );

		await page.waitForTimeout( 500 );
		await expect( dialog ).toBeHidden();

		await page.locator( '#workshops' ).scrollIntoViewIfNeeded();
		await expect( dialog ).toBeVisible();
	} );

	test( 'corner and bar leave the page usable', async ( {
		page,
		requestUtils,
	} ) => {
		await createModal( requestUtils, {
			slug: 'runtime',
			attributes: { modalLayout: 'corner' },
			meta: { triggers: [ { type: 'load', delay: 0 } ] },
		} );
		await visit( page );
		const dialog = page.locator( '#modal-runtime' );

		await expect( dialog ).toBeVisible();
		await expect( page.locator( 'html' ) ).not.toHaveClass(
			/modal-kit-locked/
		);
		expect(
			await dialog.evaluate( ( el ) => el.matches( ':modal' ) )
		).toBe( false );

		// Opened on its own, it doesn't take focus from the page.
		expect(
			await dialog.evaluate( ( el ) =>
				el.contains( el.ownerDocument.activeElement )
			)
		).toBe( false );

		// The page behind still takes clicks and scrolls.
		await scrollPage( page, 400 );
		await expect
			.poll( () => page.evaluate( () => window.scrollY ) )
			.toBeGreaterThan( 100 );

		// A link is a request: it focuses the heading, and focus returns.
		await dialog.evaluate( ( el ) => el.close() );
		await expect( dialog ).toBeHidden();

		const link = page.getByRole( 'link', { name: 'Open the modal' } );
		await link.click();
		await expect(
			dialog.getByRole( 'heading', { name: /20% off/ } )
		).toBeFocused();
		await dialog.getByRole( 'button', { name: 'Close' } ).click();
		await expect( link ).toBeFocused();
	} );

	for ( const [ name, mobileLayout, width, scrolls ] of [
		[ 'on a wide screen', 'auto', 1280, true ],
		[ 'not on a phone, where it moves to the bottom', 'auto', 390, false ],
		[ 'on a phone when it stays at the top', 'same', 390, true ],
	] ) {
		test( `a top bar can scroll with the page: ${ name }`, async ( {
			page,
			requestUtils,
		} ) => {
			await createModal( requestUtils, {
				slug: 'runtime',
				attributes: {
					modalLayout: 'bar',
					position: 'top',
					mobileLayout,
					scrollWithPage: true,
					animation: 'none',
				},
				meta: { triggers: [ { type: 'load', delay: 0 } ] },
			} );
			await page.setViewportSize( { width, height: 800 } );
			await visit( page );
			const panel = page.locator( '#modal-runtime > .modal-kit__panel' );
			const top = () =>
				panel.evaluate( ( el ) =>
					Math.round( el.getBoundingClientRect().top )
				);

			await expect( panel ).toBeVisible();

			// All of it shows, and the page makes room for it.
			const { height, content, room } = await panel.evaluate(
				( el ) => ( {
					height: el.clientHeight,
					content: el.scrollHeight,
					room:
						parseFloat(
							window.getComputedStyle( el.ownerDocument.body )[
								el.getBoundingClientRect().top < 400
									? 'paddingTop'
									: 'paddingBottom'
							]
						) || 0,
				} )
			);
			expect( content ).toBeLessThanOrEqual( height + 1 );
			expect( room ).toBeGreaterThanOrEqual( height );

			const before = await top();
			await page.evaluate( () => window.scrollTo( 0, 600 ) );
			await expect
				.poll( () => page.evaluate( () => window.scrollY ) )
				.toBe( 600 );
			expect( await top() ).toBe( scrolls ? before - 600 : before );
		} );
	}

	test( 'a bar that scrolls with the page opens and closes without moving what is being read', async ( {
		page,
		requestUtils,
	} ) => {
		await createModal( requestUtils, {
			slug: 'runtime',
			attributes: {
				modalLayout: 'bar',
				position: 'top',
				scrollWithPage: true,
				animation: 'none',
			},
			meta: { triggers: [ { type: 'load', delay: 2 } ] },
		} );
		await visit( page );
		// The mark sits in the page, where the bar's room moves it.
		await page.evaluate( () => {
			const mark = document.createElement( 'p' );
			mark.id = 'mark';
			mark.textContent = 'Mark';
			mark.style.marginBlock = '900px 2000px';
			document.querySelector( '.wp-site-blocks' ).prepend( mark );
			window.scrollTo( 0, 600 );
		} );
		const markTop = () =>
			page
				.locator( '#mark' )
				.evaluate( ( el ) =>
					Math.round( el.getBoundingClientRect().top )
				);
		const dialog = page.locator( '#modal-runtime' );
		const before = await markTop();

		await expect( dialog ).not.toHaveAttribute( 'open' );
		await expect( dialog ).toHaveAttribute( 'open', '' );
		expect( Math.abs( ( await markTop() ) - before ) ).toBeLessThan( 2 );

		// Its height changing, as when its text wraps, doesn't move it either.
		await dialog
			.locator( '> .modal-kit__panel' )
			.evaluate( ( el ) => ( el.style.minHeight = '240px' ) );
		await page.waitForTimeout( 300 );
		expect( Math.abs( ( await markTop() ) - before ) ).toBeLessThan( 2 );

		// Once the bar has been open for a moment, Firefox reports the closed
		// bar's size before its close event.
		await page.waitForTimeout( 1000 );
		await dialog.evaluate( ( el ) => el.close() );
		await expect( page.locator( 'html' ) ).not.toHaveClass(
			/modal-kit-bar-top/
		);
		expect( Math.abs( ( await markTop() ) - before ) ).toBeLessThan( 2 );
	} );

	for ( const scrollWithPage of [ false, true ] ) {
		test( `a bar opening part way does not stop a smooth scroll to a link (${
			scrollWithPage ? 'scrolls with the page' : 'stays on the screen'
		})`, async ( { page, requestUtils } ) => {
			await createModal( requestUtils, {
				slug: 'runtime',
				attributes: {
					modalLayout: 'bar',
					position: 'top',
					scrollWithPage,
					animation: 'none',
				},
				meta: { triggers: [ { type: 'scroll', percent: 5 } ] },
			} );
			await visit( page );
			const dialog = page.locator( '#modal-runtime' );

			await page.evaluate( () => {
				document.documentElement.style.scrollBehavior = 'smooth';
				window.location.hash = 'workshops';
			} );
			await expect( dialog ).toHaveAttribute( 'open', '' );

			// The section ends at the top of the screen (below the admin bar),
			// or just below a bar that stays there. On a phone the bar is at the
			// bottom.
			const bar = await dialog
				.locator( '> .modal-kit__panel' )
				.evaluate( ( el ) => {
					const { top, height } = el.getBoundingClientRect();
					return top < window.innerHeight / 2 ? height : 0;
				} );
			const adminBar = await page.evaluate(
				() =>
					parseFloat(
						window.getComputedStyle( document.documentElement )
							.scrollPaddingTop
					) || 0
			);
			const target = adminBar + ( scrollWithPage ? 0 : bar );
			await expect
				.poll( () =>
					page
						.locator( '#workshops' )
						.evaluate(
							( el, y ) =>
								Math.abs( el.getBoundingClientRect().top - y ),
							target
						)
				)
				.toBeLessThan( 3 );
		} );
	}

	for ( const modalLayout of [
		'corner',
		'centered',
		'full',
		'drawer',
		'split',
		'sheet',
	] ) {
		test( `a ${ modalLayout } modal opening part way does not send a smooth scroll back`, async ( {
			page,
			requestUtils,
		} ) => {
			await createModal( requestUtils, {
				slug: 'runtime',
				attributes: { modalLayout, animation: 'none' },
				meta: { triggers: [ { type: 'scroll', percent: 5 } ] },
			} );
			await visit( page );
			const dialog = page.locator( '#modal-runtime' );
			const top = () =>
				page
					.locator( '#workshops' )
					.evaluate( ( el ) => el.getBoundingClientRect().top );
			const padding = await page.evaluate(
				() =>
					parseFloat(
						window.getComputedStyle( document.documentElement )
							.scrollPaddingTop
					) || 0
			);

			await page.evaluate( () => {
				document.documentElement.style.scrollBehavior = 'smooth';
				window.location.hash = 'workshops';
			} );
			await expect( dialog ).toHaveAttribute( 'open', '' );
			await expect
				.poll( async () => Math.abs( ( await top() ) - padding ) )
				.toBeLessThan( 3 );
		} );
	}

	test( 'the page is locked at once when a modal opens while it’s scrolled by hand', async ( {
		page,
		requestUtils,
		isMobile,
	} ) => {
		test.skip( isMobile, 'Phones have no mouse wheel to test with.' );

		await createModal( requestUtils, {
			slug: 'runtime',
			attributes: { modalLayout: 'centered', animation: 'none' },
			meta: { triggers: [ { type: 'scroll', percent: 5 } ] },
		} );
		await visit( page );
		await page.evaluate( () => {
			const dialog = document.querySelector( '#modal-runtime' );
			new window.MutationObserver( () => {
				window.lockedOnOpen ??=
					document.documentElement.classList.contains(
						'modal-kit-locked'
					);
			} ).observe( dialog, { attributeFilter: [ 'open' ] } );
		} );

		await page.mouse.move( 200, 300 );
		for ( let i = 0; i < 10; i++ ) {
			await page.mouse.wheel( 0, 60 );
		}
		await expect( page.locator( '#modal-runtime' ) ).toHaveAttribute(
			'open',
			''
		);
		expect( await page.evaluate( () => window.lockedOnOpen ) ).toBe( true );
	} );

	test( 'a bar that scrolls with the page sits right below the admin bar when the theme positions the body', async ( {
		admin,
		page,
		requestUtils,
		isMobile,
	} ) => {
		test.skip( isMobile, 'On phones, a bar moves to the bottom.' );

		await createModal( requestUtils, {
			slug: 'runtime',
			attributes: {
				modalLayout: 'bar',
				position: 'top',
				scrollWithPage: true,
				animation: 'none',
			},
			meta: { triggers: [ { type: 'load', delay: 2 } ] },
		} );
		await admin.visitAdminPage( 'index.php' );
		await page.goto( '/' );
		await page.addStyleTag( { content: 'body { position: relative; }' } );

		const panel = page.locator( '#modal-runtime > .modal-kit__panel' );
		await expect( panel ).toBeVisible();

		const [ bar, adminBar ] = await Promise.all( [
			panel.boundingBox(),
			page.locator( '#wpadminbar' ).boundingBox(),
		] );
		expect( Math.round( bar.y ) ).toBe( Math.round( adminBar.height ) );
	} );

	for ( const [ name, triggers ] of [
		[ 'without triggers', [] ],
		[ 'after a delay', [ { type: 'load', delay: 1 } ] ],
	] ) {
		test( `an inline modal that opens by itself leaves the page where it is: ${ name }`, async ( {
			page,
			requestUtils,
		} ) => {
			await createModal( requestUtils, {
				slug: 'runtime',
				attributes: { modalLayout: 'inline' },
				meta: { triggers },
			} );
			await visit( page );

			const dialog = page.locator( 'main #modal-runtime' );
			await expect( dialog ).toHaveAttribute( 'open', '' );
			await expect( dialog ).not.toBeInViewport();
			expect( await page.evaluate( () => window.scrollY ) ).toBe( 0 );

			// It isn't left inert: its controls work once it's reached.
			await dialog.getByRole( 'button', { name: 'Close' } ).click();
			await expect( dialog ).not.toHaveAttribute( 'open' );
		} );
	}

	test( 'a link to an inline modal goes to it', async ( {
		page,
		requestUtils,
	} ) => {
		await createModal( requestUtils, {
			slug: 'runtime',
			attributes: { modalLayout: 'inline' },
			meta: { triggers: [ { type: 'load', delay: 60 } ] },
		} );
		await visit( page );
		await page.getByRole( 'link', { name: 'Open the modal' } ).click();

		await expect( page.locator( 'main #modal-runtime' ) ).toBeInViewport();
	} );

	test( 'inline modals render in the content flow', async ( {
		page,
		requestUtils,
	} ) => {
		await createModal( requestUtils, {
			slug: 'runtime',
			attributes: { modalLayout: 'inline' },
			meta: { triggers: [ { type: 'load', delay: 0 } ] },
		} );
		await visit( page );

		const dialog = page.locator( 'main #modal-runtime' );
		await expect( dialog ).toBeVisible();
	} );

	test( 'without JavaScript, the link shows the modal as an in-page panel', async ( {
		browser,
		requestUtils,
	} ) => {
		await createModal( requestUtils, { slug: 'runtime' } );
		const context = await browser.newContext( {
			javaScriptEnabled: false,
			baseURL: process.env.WP_BASE_URL,
		} );
		const page = await context.newPage();
		const dialog = page.locator( '#modal-runtime' );

		await page.goto( pageUrl );
		await expect( dialog ).toBeHidden();

		await page.goto( pageUrl + '#modal-runtime' );
		await expect( dialog ).toBeVisible();
		await expect(
			dialog.getByRole( 'heading', { name: /20% off/ } )
		).toBeVisible();
		await context.close();
	} );
} );
