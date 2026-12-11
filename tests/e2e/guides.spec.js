/**
 * The Dashboard and editor guides: shown once per person, opened again on
 * request, turned off in Settings, and shown again from Settings.
 *
 * The test site counts every guide as seen, so these tests mark them unseen
 * first, and put the person's preferences back as they were after.
 */
const { test, expect } = require( '@wordpress/e2e-test-utils-playwright' );
const { deleteAllModals, setSettings } = require( './utils/modals' );

const DASHBOARD = [ 'edit.php', 'post_type=mk_modal&page=modal-kit-dashboard' ];

// The person's saved preferences before these tests (WordPress's own
// included, such as its welcome guide), without Modal Kit's.
let original = {};

/**
 * Saves the person's preferences.
 *
 * @param {Object} requestUtils e2e request utils.
 * @param {Object} preferences  Preferences by scope.
 * @return {Promise} Request.
 */
const savePreferences = ( requestUtils, preferences ) =>
	requestUtils.rest( {
		path: '/wp/v2/users/me',
		method: 'POST',
		data: {
			meta: {
				persisted_preferences: {
					...preferences,
					_modified: new Date().toISOString(),
				},
			},
		},
	} );

/**
 * Marks guides as not seen yet, keeping every other preference.
 *
 * @param {Object}   requestUtils e2e request utils.
 * @param {string[]} keys         Guide keys.
 * @return {Promise} Request.
 */
const unseen = ( requestUtils, keys ) =>
	savePreferences( requestUtils, {
		...original,
		'modal-kit': Object.fromEntries(
			keys.map( ( key ) => [ key, false ] )
		),
	} );

/**
 * The editor guide's pages, read by moving through it.
 *
 * @param {import('@playwright/test').Locator} guide Guide.
 * @return {Promise<Array<{heading: string, text: string}>>} Pages.
 */
async function readPages( guide ) {
	const seen = [];

	for ( let i = 0; i < 10; i++ ) {
		seen.push( {
			heading: await guide
				.getByRole( 'heading', { level: 1 } )
				.innerText(),
			text: await guide.locator( '.modal-kit-guide__text' ).innerText(),
		} );

		const next = guide.getByRole( 'button', { name: 'Next' } );

		if ( ! ( await next.isVisible() ) ) {
			break;
		}

		await next.click();
	}

	return seen;
}

test.describe( 'Guides', () => {
	test.beforeAll( async ( { requestUtils } ) => {
		const me = await requestUtils.rest( {
			path: '/wp/v2/users/me',
			params: { context: 'edit' },
		} );
		const {
			'modal-kit': guides,
			_modified: modified,
			...rest
		} = me.meta?.persisted_preferences ?? {};

		original = rest;
	} );

	test.afterEach( async ( { requestUtils } ) => {
		await savePreferences( requestUtils, original );
		await setSettings( requestUtils, 'dashboard_settings', {} );
	} );

	test.afterAll( async ( { requestUtils } ) => {
		await deleteAllModals( requestUtils );
	} );

	test( 'the Dashboard guide shows once, and again when asked', async ( {
		admin,
		page,
		requestUtils,
	} ) => {
		await unseen( requestUtils, [ 'dashboardGuide' ] );
		await admin.visitAdminPage( ...DASHBOARD );

		const guide = page.getByRole( 'dialog', {
			name: 'About the Modal Kit Dashboard',
		} );
		await expect( guide ).toContainText( 'Everything at a glance' );
		await guide.getByRole( 'button', { name: 'Next' } ).click();
		await expect( guide ).toContainText( 'Make it yours' );
		await guide.getByRole( 'button', { name: 'Next' } ).click();
		await expect( guide ).toContainText( 'We’ll flag anything odd' );
		await guide.getByRole( 'button', { name: 'Got it' } ).click();
		await expect( guide ).toBeHidden();

		// Seen: not again.
		await page.reload();
		await expect(
			page.getByRole( 'heading', { name: 'Dashboard', level: 1 } )
		).toBeVisible();
		await expect( guide ).toHaveCount( 0 );

		// The command palette's Show the guide.
		await page.keyboard.press( 'ControlOrMeta+k' );
		await page
			.getByRole( 'combobox', { name: 'Search commands and settings' } )
			.fill( 'Modal Kit: Show the guide' );
		await page
			.getByRole( 'option' )
			.filter( { hasText: 'Modal Kit: Show the guide' } )
			.click();
		await expect( guide ).toContainText( 'Everything at a glance' );
	} );

	test( 'turned off in Settings, the Dashboard guide shows only when asked', async ( {
		admin,
		page,
		requestUtils,
	} ) => {
		await unseen( requestUtils, [ 'dashboardGuide' ] );
		await setSettings( requestUtils, 'dashboard_settings', {
			guides: false,
		} );

		await admin.visitAdminPage( ...DASHBOARD );
		await expect(
			page.getByRole( 'heading', { name: 'Dashboard', level: 1 } )
		).toBeVisible();

		const guide = page.getByRole( 'dialog', {
			name: 'About the Modal Kit Dashboard',
		} );
		await expect( guide ).toHaveCount( 0 );

		await admin.visitAdminPage(
			DASHBOARD[ 0 ],
			`${ DASHBOARD[ 1 ] }&guide=1`
		);
		await expect( guide ).toBeVisible();
	} );

	test( 'the editor guide follows the template, once', async ( {
		admin,
		page,
		requestUtils,
	} ) => {
		await unseen( requestUtils, [ 'editorGuide' ] );
		await admin.createNewPost( { postType: 'mk_modal' } );

		const picker = page.getByRole( 'dialog', {
			name: 'Choose a starting layout',
		} );
		await picker.getByRole( 'button', { name: 'Discount code' } ).click();
		await picker
			.getByRole( 'button', { name: 'Use “Discount code”' } )
			.click();

		const guide = page.getByRole( 'dialog', {
			name: 'Getting started with your modal',
		} );
		await expect( guide ).toContainText(
			'This is the Discount code template'
		);
		const pages = await readPages( guide );

		expect( pages.map( ( { heading } ) => heading ) ).toEqual( [
			'Your modal is ready',
			'Pick how it appears',
			'Choose when it opens',
			'Decide who sees it',
			'Publish when it’s ready',
		] );
		expect( pages[ 3 ].text ).toMatch(
			/The site-wide limit of 1 modal opening by itself per page still applies\.$/
		);
		await guide.getByRole( 'button', { name: 'Start editing' } ).click();
		await expect( guide ).toBeHidden();

		const snackbar = page
			.locator( '.components-snackbar' )
			.filter( { hasText: 'Guide closed' } );
		await expect( snackbar ).toBeVisible();

		// The snackbar's Show again.
		await snackbar.getByRole( 'button', { name: 'Show again' } ).click();
		await expect( guide ).toBeVisible();
		await guide.getByRole( 'button', { name: 'Close' } ).click();

		// Seen: a second modal gets no guide.
		await admin.createNewPost( { postType: 'mk_modal' } );
		await page.getByRole( 'button', { name: 'Start blank' } ).click();
		await expect(
			page.getByRole( 'dialog', { name: 'Choose a starting layout' } )
		).toBeHidden();
		await expect( guide ).toHaveCount( 0 );

		// ⋮ Options brings it back (from WordPress 7.2, under Panels, where
		// the editor puts plugins' menu items).
		await page
			.getByRole( 'region', { name: 'Editor top bar' } )
			.getByRole( 'button', { name: 'Options' } )
			.click();
		const item = page.getByRole( 'menuitem', {
			name: 'Show the Modal Kit guide',
		} );
		const panels = page.getByRole( 'menuitem', {
			name: 'Panels',
			exact: true,
		} );
		if ( ! ( await item.isVisible() ) && ( await panels.count() ) ) {
			await panels.click();
		}
		await item.click();
		await expect( guide ).toBeVisible();
	} );

	test( 'the editor guide for a blank start, and for a link to a template', async ( {
		admin,
		page,
		requestUtils,
	} ) => {
		await unseen( requestUtils, [ 'editorGuide' ] );
		await admin.createNewPost( { postType: 'mk_modal' } );
		await page.getByRole( 'button', { name: 'Start blank' } ).click();

		const guide = page.getByRole( 'dialog', {
			name: 'Getting started with your modal',
		} );
		await expect(
			guide.getByRole( 'heading', { name: 'A blank modal' } )
		).toBeVisible();
		// Closing counts as seen, as finishing does.
		const saved = page.waitForResponse(
			( response ) =>
				response.url().includes( '/wp/v2/users/me' ) &&
				response.request().method() !== 'GET'
		);
		await guide.getByRole( 'button', { name: 'Close' } ).click();
		await saved;

		// A modal started from a link to a template.
		await unseen( requestUtils, [ 'editorGuide' ] );
		await admin.visitAdminPage(
			'post-new.php',
			'post_type=mk_modal&mk_pattern=modal-kit/discount-code'
		);
		await expect( guide ).toContainText(
			'This is the Discount code template'
		);
	} );

	test( 'Settings → Dashboard shows my guides again', async ( {
		admin,
		page,
	} ) => {
		await admin.visitAdminPage(
			'edit.php',
			'post_type=mk_modal&page=modal-kit-settings#dashboard'
		);

		const card = page.locator( '#modal-kit-card-milestones' );
		await card
			.getByRole( 'button', { name: 'Show my guides again' } )
			.click();
		await expect(
			page
				.getByText(
					'Your guides will show again the next time you open the Dashboard or start a modal.'
				)
				.first()
		).toBeVisible();

		await admin.visitAdminPage( ...DASHBOARD );
		await expect(
			page.getByRole( 'dialog', {
				name: 'About the Modal Kit Dashboard',
			} )
		).toBeVisible();
	} );
} );
