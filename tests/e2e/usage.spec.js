/**
 * Usage counts: what the browser sends and what the site stores.
 */
const { test, expect } = require( '@wordpress/e2e-test-utils-playwright' );
const {
	createModal,
	deleteAllModals,
	freshStorage,
	setSettings,
} = require( './utils/modals' );

let pageUrl;

/**
 * A modal's counts, by device.
 *
 * @param {Object} requestUtils e2e request utils.
 * @param {number} modal        Modal id.
 * @return {Promise<Object>} { desktop: { armed, shown, clicks, quick_closes } }.
 */
const usage = ( requestUtils, modal ) =>
	requestUtils.rest( {
		path: '/modal-kit-e2e/v1/usage',
		params: { modal },
	} );

test.describe( 'Usage counts', () => {
	test.beforeAll( async ( { requestUtils } ) => {
		await deleteAllModals( requestUtils );
		const created = await requestUtils.createPage( {
			title: 'Usage test',
			status: 'publish',
			content:
				'<!-- wp:paragraph --><p>Notebooks and pens.</p><!-- /wp:paragraph -->',
		} );
		pageUrl = new URL( created.link ).pathname;
	} );

	test.beforeEach( async ( { page, requestUtils } ) => {
		await freshStorage( page );
		await requestUtils.rest( {
			path: '/modal-kit-e2e/v1/usage',
			method: 'DELETE',
		} );
	} );

	test.afterEach( async ( { requestUtils } ) => {
		await deleteAllModals( requestUtils );
		await setSettings( requestUtils, 'usage', {} );
	} );

	test.afterAll( async ( { requestUtils } ) => {
		await requestUtils.deleteAllPages();
	} );

	test( 'armed, shown and one click per showing reach the site', async ( {
		page,
		requestUtils,
	} ) => {
		const modal = await createModal( requestUtils, {
			slug: 'usage-counted',
			meta: { triggers: [ { type: 'load', delay: 0 } ] },
		} );

		await page.goto( pageUrl );
		const dialog = page.getByRole( 'dialog' );
		await expect( dialog ).toBeVisible();

		const button = dialog.getByText( 'Shop the sale' );
		await button.click();
		await button.click();

		// Leaving the page sends what's waiting.
		await page.goto( 'about:blank' );

		await expect
			.poll( () => usage( requestUtils, modal.id ) )
			.toEqual( {
				desktop: { armed: 1, shown: 1, clicks: 1, quick_closes: 0 },
			} );
	} );

	test( 'closing within 3 seconds is a quick close, on the visitor’s device', async ( {
		page,
		requestUtils,
	} ) => {
		const modal = await createModal( requestUtils, {
			slug: 'usage-quick',
			meta: { triggers: [ { type: 'load', delay: 0 } ] },
		} );

		await page.setViewportSize( { width: 390, height: 844 } );
		await page.goto( pageUrl );
		await expect( page.getByRole( 'dialog' ) ).toBeVisible();
		await page.keyboard.press( 'Escape' );
		await expect( page.getByRole( 'dialog' ) ).toBeHidden();
		await page.goto( 'about:blank' );

		await expect
			.poll( () => usage( requestUtils, modal.id ) )
			.toEqual( {
				mobile: { armed: 1, shown: 1, clicks: 0, quick_closes: 1 },
			} );
	} );

	test( 'a link-only modal is shown but never armed', async ( {
		page,
		requestUtils,
	} ) => {
		const modal = await createModal( requestUtils, {
			slug: 'usage-link',
		} );

		await page.goto( `${ pageUrl }#modal-usage-link` );
		await expect( page.getByRole( 'dialog' ) ).toBeVisible();
		await page.goto( 'about:blank' );

		await expect
			.poll( () => usage( requestUtils, modal.id ) )
			.toEqual( {
				desktop: { armed: 0, shown: 1, clicks: 0, quick_closes: 0 },
			} );
	} );

	test( 'with counting off, or for a left-out administrator, the page sends nothing', async ( {
		page,
		requestUtils,
	} ) => {
		await createModal( requestUtils, {
			slug: 'usage-off',
			meta: { triggers: [ { type: 'load', delay: 0 } ] },
		} );
		const sent = [];
		page.on( 'request', ( request ) => {
			if ( request.url().includes( 'modal-kit/v1/events' ) ) {
				sent.push( request.url() );
			}
		} );

		for ( const settings of [
			{ count: false },
			{ count: true, excludeAdmins: true },
		] ) {
			await setSettings( requestUtils, 'usage', settings );
			// By its link: the trigger opens it once per visitor.
			await page.goto( `${ pageUrl }#modal-usage-off` );
			await expect( page.getByRole( 'dialog' ) ).toBeVisible();
			await page.keyboard.press( 'Escape' );
			await page.goto( 'about:blank' );
		}

		expect( sent ).toEqual( [] );
	} );
} );
