/**
 * The Dashboard: the menu, loading states, each person's layout, the first
 * run, and Pro's pages on the free plan.
 */
const { test, expect } = require( '@wordpress/e2e-test-utils-playwright' );
const {
	createModal,
	deleteAllModals,
	resetDismissals,
} = require( './utils/modals' );

const DASHBOARD = [ 'edit.php', 'post_type=mk_modal&page=modal-kit-dashboard' ];

/**
 * Clears the current person's Dashboard layout.
 *
 * @param {Object} requestUtils e2e request utils.
 * @return {Promise} Request.
 */
const resetLayout = ( requestUtils ) =>
	requestUtils.rest( {
		path: '/modal-kit/v1/dashboard/layout',
		method: 'POST',
		data: { layout: {} },
	} );

/**
 * Counts views and clicks as a visitor's browser would.
 *
 * @param {Object} requestUtils e2e request utils.
 * @param {number} modal        Modal id.
 * @param {Object} counts       { shown, click }.
 * @return {Promise} Request.
 */
const count = ( requestUtils, modal, counts ) => {
	const { shown = 0, click = 0 } = counts;

	return requestUtils.rest( {
		path: '/modal-kit/v1/events',
		method: 'POST',
		data: {
			events: [
				...Array( shown ).fill( {
					type: 'shown',
					modal,
					device: 'desktop',
				} ),
				...Array( click ).fill( {
					type: 'click',
					modal,
					device: 'desktop',
				} ),
			],
		},
	} );
};

/**
 * A summary tile by its label.
 *
 * @param {import('@playwright/test').Page} page  Page.
 * @param {string}                          label Label.
 * @return {import('@playwright/test').Locator} Tile.
 */
const tile = ( page, label ) =>
	page.locator( '.modal-kit-tile' ).filter( {
		has: page.locator( '.modal-kit-tile__label' ).getByText( label, {
			exact: true,
		} ),
	} );

/**
 * Waits for the layout to be saved.
 *
 * @param {import('@playwright/test').Page} page    Page.
 * @param {(layout: Object) => boolean}     [check] Which save.
 * @return {Promise} The response.
 */
const layoutSaved = ( page, check = () => true ) =>
	page.waitForResponse(
		( response ) =>
			/dashboard(%2F|\/)layout/.test( response.url() ) &&
			response.request().method() === 'POST' &&
			check( response.request().postDataJSON()?.layout ?? {} )
	);

test.describe( 'Dashboard', () => {
	test.beforeEach( async ( { requestUtils } ) => {
		await deleteAllModals( requestUtils );
		await resetLayout( requestUtils );
		await requestUtils.rest( {
			path: '/modal-kit-e2e/v1/usage',
			method: 'DELETE',
		} );
	} );

	test.afterAll( async ( { requestUtils } ) => {
		await deleteAllModals( requestUtils );
		await resetLayout( requestUtils );
		await resetDismissals( requestUtils );
	} );

	test( 'is first in the menu, and every earlier page keeps its address', async ( {
		admin,
		page,
		isMobile,
	} ) => {
		await admin.visitAdminPage( 'index.php' );

		const menu = page.locator( '#menu-posts-mk_modal' );
		// The text as written: phones fold the menu away, so the badge's
		// capitals (drawn by CSS) aren't there to read.
		const items = await menu
			.locator( '.wp-submenu li:not(.wp-submenu-head) a' )
			.allTextContents();

		expect(
			items.map( ( text ) => text.replace( /\s+/g, ' ' ).trim() )
		).toEqual( [
			'Dashboard',
			'All Modals',
			'Add New Modal',
			'Results Pro',
			'A/B Tests Pro',
			'Submissions Pro',
			'Settings',
		] );

		// Phones fold the menu away: follow its link instead.
		if ( isMobile ) {
			await page.goto(
				`/wp-admin/${ await menu
					.locator( '> a' )
					.getAttribute( 'href' ) }`
			);
		} else {
			await menu.locator( '> a' ).click();
		}
		await expect(
			page.getByRole( 'heading', { name: 'Dashboard', level: 1 } )
		).toBeVisible();

		for ( const [ path, query, heading ] of [
			[ 'edit.php', 'post_type=mk_modal', 'Modals' ],
			[
				'edit.php',
				'post_type=mk_modal&page=modal-kit-settings',
				'Settings',
			],
		] ) {
			await admin.visitAdminPage( path, query );
			await expect(
				page.getByRole( 'heading', { name: heading, level: 1 } )
			).toBeVisible();
		}
	} );

	test( 'shows skeletons first, then the numbers', async ( {
		admin,
		page,
		requestUtils,
		isMobile,
	} ) => {
		const modal = await createModal( requestUtils, {
			slug: 'autumn-sale',
			title: 'Autumn sale',
			meta: { triggers: [ { type: 'scroll', percent: 50 } ] },
		} );
		await count( requestUtils, modal.id, { shown: 4, click: 1 } );

		let release;
		const held = new Promise( ( resolve ) => ( release = resolve ) );
		await page.route(
			/dashboard%2Fsummary|dashboard\/summary/,
			async ( route ) => {
				await held;
				await route.continue();
			}
		);

		await admin.visitAdminPage( ...DASHBOARD );
		await expect(
			page.locator( '.modal-kit-tiles.is-loading' )
		).toBeVisible();
		await expect(
			page.getByRole( 'heading', { name: 'Your modals', level: 2 } )
		).toBeVisible();

		release();
		const shown = tile( page, 'Times shown' );
		await expect( shown.locator( '.modal-kit-tile__value' ) ).toHaveText(
			'4'
		);
		await expect( tile( page, 'Button clicks' ) ).toContainText(
			'25% of times shown'
		);

		const row = page
			.locator( '#modal-kit-panel-modals' )
			.getByRole( 'row', { name: /Autumn sale/ } );
		await expect( row ).toContainText( 'Centered · Scroll 50%' );
		await expect( row ).toContainText( 'Live' );
		await expect( row ).toContainText( '25%' );
		// Phones leave the trend line out of the row.
		await expect(
			row.getByRole( 'img', { name: /times shown each day/ } )
		).toBeVisible( { visible: ! isMobile } );

		// A new range dims the numbers instead of blanking them.
		await page.route(
			/dashboard%2Fmodals|dashboard\/modals/,
			async ( route ) => {
				await new Promise( ( resolve ) => setTimeout( resolve, 800 ) );
				await route.continue();
			}
		);
		await page
			.getByRole( 'combobox', { name: 'Date range' } )
			.selectOption( '7d' );
		await expect(
			page.getByText( 'Updating for the last 7 days…' )
		).toBeVisible();
		await expect( row ).toBeVisible();
		await expect(
			page.getByText( 'Updating for the last 7 days…' )
		).toBeHidden();
	} );

	test( 'a panel that fails says so on its own', async ( {
		admin,
		page,
		requestUtils,
	} ) => {
		await createModal( requestUtils, {
			slug: 'welcome',
			title: 'Welcome',
		} );

		let fail = true;
		await page.route( /dashboard%2Fmodals|dashboard\/modals/, ( route ) =>
			fail
				? route.fulfill( {
						status: 504,
						contentType: 'application/json',
						body: JSON.stringify( {
							code: 'timeout',
							message: 'Gateway timeout',
							data: { status: 504 },
						} ),
					} )
				: route.continue()
		);

		await admin.visitAdminPage( ...DASHBOARD );
		await expect(
			page.locator( '.modal-kit-panel-state__title' )
		).toHaveText( 'Couldn’t load your modals' );
		await expect(
			page.getByText( 'The site didn’t answer in time (error 504).' )
		).toBeVisible();
		await expect( tile( page, 'Live modals' ) ).toContainText( '1' );

		fail = false;
		await page.getByRole( 'button', { name: 'Try again' } ).click();
		await expect(
			page.getByRole( 'row', { name: /Welcome/ } )
		).toBeVisible();
	} );

	test( 'Screen Options and the panel order are saved per person', async ( {
		admin,
		page,
		requestUtils,
		isMobile,
	} ) => {
		test.skip( isMobile, 'Phones use the Customise sheet instead.' );
		await createModal( requestUtils, {
			slug: 'welcome',
			title: 'Welcome',
		} );
		await admin.visitAdminPage( ...DASHBOARD );

		await page.locator( '#show-settings-link' ).click();
		const options = page.locator( '#modal-kit-screen-options' );
		await options.getByRole( 'checkbox', { name: 'Mobile share' } ).check();
		const hidden = layoutSaved( page, ( layout ) =>
			( layout.panels ?? [] ).some(
				( p ) => p.id === 'setup' && ! p.visible
			)
		);
		await options.getByRole( 'checkbox', { name: 'Your setup' } ).uncheck();
		await hidden;

		await expect(
			page.getByRole( 'heading', { name: 'Your setup', level: 2 } )
		).toBeHidden();
		await expect( tile( page, 'Mobile share' ) ).toBeVisible();
		// Five at most.
		await expect(
			options.getByRole( 'checkbox', { name: 'Live modals' } )
		).toBeChecked();

		await page.reload();
		await expect( tile( page, 'Mobile share' ) ).toBeVisible();
		await expect(
			page.getByRole( 'heading', { name: 'Your setup', level: 2 } )
		).toBeHidden();

		// Back on, then moved with the keyboard controls.
		await page.locator( '#show-settings-link' ).click();
		await options.getByRole( 'checkbox', { name: 'Your setup' } ).check();
		await options
			.getByRole( 'button', { name: 'Move panels on the page' } )
			.click();
		await expect(
			page.locator( '.modal-kit-dashboard__arranging' )
		).toBeVisible();

		await page
			.getByRole( 'button', { name: 'More options for Your setup' } )
			.click();
		await page
			.getByRole( 'menuitem', { name: 'Move to the main column' } )
			.click();
		// Up past Where they're seen, Coming up and Your modals.
		const up = page.getByRole( 'button', { name: 'Move Your setup up' } );
		await up.click();
		await up.click();
		await up.click();
		await expect(
			page.getByRole( 'button', { name: 'Move Your setup down' } )
		).toBeFocused();

		const mainOrder = () =>
			page
				.locator(
					'.modal-kit-dashboard__column.is-main > .modal-kit-panel'
				)
				.evaluateAll( ( panels ) =>
					panels
						.map( ( p ) => p.dataset.panel )
						.filter( ( id ) => id === 'setup' || id === 'modals' )
				);

		await expect.poll( mainOrder ).toEqual( [ 'setup', 'modals' ] );

		// Dragging by the header puts it back below.
		// Both panels on screen, so the drag doesn't scroll halfway.
		await page.setViewportSize( { width: 1280, height: 1800 } );
		const modals = page.locator( '#modal-kit-panel-modals' );
		const box = await modals.boundingBox();
		const dropped = layoutSaved( page, ( layout ) => {
			const panels = layout.panels ?? [];
			const order = panels.map( ( p ) => p.id );
			const setup = panels.find( ( p ) => p.id === 'setup' );

			return (
				setup?.column === 'main' &&
				order.indexOf( 'modals' ) < order.indexOf( 'setup' )
			);
		} );
		await page
			.locator( '#modal-kit-panel-setup .modal-kit-panel__header' )
			.dragTo( modals, {
				targetPosition: { x: 40, y: box.height - 4 },
			} );
		await expect.poll( mainOrder ).toEqual( [ 'modals', 'setup' ] );
		await dropped;
		await page.getByRole( 'button', { name: 'Done' } ).click();

		await page.reload();
		await expect.poll( mainOrder ).toEqual( [ 'modals', 'setup' ] );

		// Saved for this person through the REST route.
		const layout = await requestUtils.rest( {
			path: '/modal-kit/v1/dashboard/layout',
		} );
		expect( layout.panels.find( ( p ) => p.id === 'setup' ).column ).toBe(
			'main'
		);

		await page.locator( '#show-settings-link' ).click();
		await options
			.getByRole( 'button', { name: 'Reset to default' } )
			.click();
		await expect.poll( mainOrder ).toEqual( [ 'modals' ] );
	} );

	test( 'on a phone, Customise shows, hides and moves panels', async ( {
		admin,
		page,
		requestUtils,
		isMobile,
	} ) => {
		test.skip( ! isMobile, 'Screen Options does this above phone size.' );
		await createModal( requestUtils, {
			slug: 'welcome',
			title: 'Welcome',
		} );
		await admin.visitAdminPage( ...DASHBOARD );
		await expect( page.locator( '#show-settings-link' ) ).toBeHidden();

		const customise = page.getByRole( 'button', { name: 'Customise' } );
		await customise.click();
		const sheet = page.getByRole( 'dialog', {
			name: 'Customise Dashboard',
		} );
		const hidden = layoutSaved( page, ( layout ) =>
			( layout.panels ?? [] ).some(
				( p ) => p.id === 'setup' && ! p.visible
			)
		);
		await sheet.getByLabel( 'Your setup', { exact: true } ).uncheck();
		await hidden;
		await expect(
			sheet.getByRole( 'button', { name: 'Move Your setup up' } )
		).toHaveCount( 0 );

		const order = () =>
			requestUtils
				.rest( { path: '/modal-kit/v1/dashboard/layout' } )
				.then( ( layout ) =>
					( layout.panels ?? [] ).map( ( p ) => p.id )
				);
		const before = await order();
		const down = sheet.getByRole( 'button', {
			name: 'Move Your modals down',
		} );
		await down.click();
		await expect( down ).toBeFocused();
		await expect
			.poll( async () => {
				const after = await order();
				return (
					after.indexOf( 'modals' ) - before.indexOf( 'modals' ) > 0
				);
			} )
			.toBe( true );

		await sheet.getByRole( 'button', { name: 'Done' } ).click();
		await expect( sheet ).toHaveCount( 0 );
		await expect( customise ).toBeFocused();
		await expect(
			page.getByRole( 'heading', { name: 'Your setup', level: 2 } )
		).toBeHidden();

		await page.reload();
		await expect(
			page.getByRole( 'heading', { name: 'Your modals', level: 2 } )
		).toBeVisible();
		await expect(
			page.getByRole( 'heading', { name: 'Your setup', level: 2 } )
		).toBeHidden();
	} );

	test( 'the first visit shows the checklist and starters', async ( {
		admin,
		page,
	} ) => {
		await admin.visitAdminPage( ...DASHBOARD );

		await expect(
			page.getByRole( 'heading', { name: 'Welcome to Modal Kit' } )
		).toBeVisible();
		await expect(
			page.getByRole( 'link', { name: 'Start blank' } )
		).toHaveAttribute( 'href', /mk_pattern=blank/ );
		await expect(
			page.getByRole( 'heading', { name: 'Start from a template' } )
		).toBeVisible();
		await expect( page.getByText( 'No numbers yet' ) ).toBeVisible();
		await expect( page.locator( '#show-settings-link' ) ).toHaveCount( 0 );

		await page
			.getByRole( 'button', { name: 'Hide this checklist' } )
			.click();
		await layoutSaved( page );
		await expect(
			page.getByRole( 'heading', { name: 'Welcome to Modal Kit' } )
		).toBeHidden();
		await page.reload();
		await expect(
			page.getByRole( 'heading', { name: 'Start from a template' } )
		).toBeVisible();
		await expect(
			page.getByRole( 'heading', { name: 'Welcome to Modal Kit' } )
		).toBeHidden();
	} );

	test( 'the Pro note can be dismissed', async ( {
		admin,
		page,
		requestUtils,
	} ) => {
		await resetDismissals( requestUtils );
		await createModal( requestUtils, {
			slug: 'welcome',
			title: 'Welcome',
		} );
		await admin.visitAdminPage( ...DASHBOARD );

		const note = page.locator( '.modal-kit-pro-note' );
		await expect( note ).toContainText( 'Which modal sells the most?' );
		const dismissed = page.waitForResponse( ( response ) =>
			/users(%2F|\/)me/.test( response.url() )
		);
		await note.getByRole( 'button', { name: 'Not now' } ).click();
		await expect( note ).toBeHidden();
		await dismissed;

		await page.reload();
		await expect( page.locator( '#modal-kit-panel-modals' ) ).toBeVisible();
		await expect( note ).toBeHidden();
	} );

	for ( const [ slug, heading, upsell ] of [
		[ 'modal-kit-results', 'Results', 'See what every modal earns' ],
		[ 'modal-kit-tests', 'A/B Tests', 'A/B testing is part of Pro' ],
		[
			'modal-kit-submissions',
			'Submissions',
			'Collect emails inside your modals',
		],
	] ) {
		test( `${ heading } on the free plan shows sample data and asks nothing of the site`, async ( {
			admin,
			page,
		} ) => {
			const requests = [];
			page.on( 'request', ( request ) => {
				// Other plugins poll admin-ajax on every screen; only
				// Modal Kit's own requests count.
				const own =
					/wp-json|rest_route/.test( request.url() ) ||
					/action=modal_kit/.test( request.postData() ?? '' );

				if ( own ) {
					requests.push( request.url() );
				}
			} );

			await admin.visitAdminPage(
				'edit.php',
				`post_type=mk_modal&page=${ slug }`
			);

			await expect(
				page.getByRole( 'heading', { name: heading, level: 1 } )
			).toBeVisible();
			await expect(
				page.getByText( 'Sample data', { exact: true } )
			).toBeVisible();
			await expect(
				page.getByRole( 'heading', { name: upsell } )
			).toBeVisible();
			await expect(
				page.getByRole( 'link', { name: /Upgrade to Pro/ } )
			).toBeVisible();
			await expect(
				page.locator( '.modal-kit-pro-preview__sample' )
			).toHaveAttribute( 'aria-hidden', 'true' );
			await page.waitForLoadState( 'networkidle' );

			expect( requests ).toEqual( [] );
		} );
	}
} );
