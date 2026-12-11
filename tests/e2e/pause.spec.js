/**
 * Pause all: from the Dashboard switch, Settings → Tools, the banner on
 * other Modal Kit screens and the command palette; what visitors see while
 * paused; and the admin bar item.
 */
const { test, expect } = require( '@wordpress/e2e-test-utils-playwright' );
const {
	createModal,
	deleteAllModals,
	newBlankModal,
} = require( './utils/modals' );

const DASHBOARD = [ 'edit.php', 'post_type=mk_modal&page=modal-kit-dashboard' ];
const SETTINGS = [ 'edit.php', 'post_type=mk_modal&page=modal-kit-settings' ];
const SLUG = 'pause-sale';

/**
 * Resumes through the route, whatever the state.
 *
 * @param {Object} requestUtils e2e request utils.
 * @return {Promise} Request.
 */
const resume = ( requestUtils ) =>
	requestUtils.rest( { path: '/modal-kit/v1/pause', method: 'DELETE' } );

/**
 * Whether the modal is in the page's HTML.
 *
 * @param {import('@playwright/test').Page} page  Page.
 * @param {string}                          [url] Address.
 * @return {Promise<boolean>} Printed.
 */
const printed = async ( page, url = '/' ) => {
	await page.goto( url );

	return ( await page.locator( `#modal-${ SLUG }` ).count() ) > 0;
};

test.describe( 'Pause all', () => {
	test.beforeAll( async ( { requestUtils } ) => {
		await deleteAllModals( requestUtils );
		await createModal( requestUtils, {
			slug: SLUG,
			title: 'Pause sale',
			meta: { triggers: [ { type: 'load', delay: 0 } ] },
		} );
	} );

	test.afterEach( async ( { requestUtils } ) => {
		await resume( requestUtils );
	} );

	test.afterAll( async ( { requestUtils } ) => {
		await deleteAllModals( requestUtils );
	} );

	test( 'the Dashboard switch pauses after asking, and the banner resumes', async ( {
		admin,
		page,
	} ) => {
		await admin.visitAdminPage( ...DASHBOARD );

		const bar = page.locator( '#wp-admin-bar-modal-kit-paused' );
		await expect( bar ).toBeHidden();

		await page.getByLabel( 'Modals on' ).click();

		const dialog = page.getByRole( 'dialog', {
			name: 'Pause all modals?',
		} );
		await expect( dialog ).toContainText(
			'1 live modal stops showing straight away'
		);

		// Cancel changes nothing.
		await dialog.getByRole( 'button', { name: 'Cancel' } ).click();
		await expect( dialog ).toBeHidden();
		await expect( page.getByLabel( 'Modals on' ) ).toBeVisible();

		await page.getByLabel( 'Modals on' ).click();
		await dialog.getByLabel( 'Reason (optional)' ).fill( 'Checkout bug' );
		await expect(
			dialog.getByLabel( 'Automatically at a set time' )
		).toBeChecked();
		await expect( dialog.getByLabel( 'Resume at' ) ).toBeVisible();
		await dialog
			.getByRole( 'button', { name: 'Pause all modals' } )
			.click();

		const banner = page.getByRole( 'region', { name: 'Modals paused' } );
		await expect( banner ).toContainText( 'All modals are paused' );
		await expect( banner ).toContainText( 'for “Checkout bug”' );
		await expect( banner ).toContainText( 'Resumes on its own' );
		await expect(
			page.getByLabel( 'Modals paused' ).first()
		).toBeVisible();

		// The admin bar shows it without a reload.
		await expect( bar ).toBeVisible();

		// The tiles say so.
		const live = page
			.locator( '.modal-kit-tile' )
			.filter( { hasText: 'Live modals' } );
		await expect( live ).toContainText( '0 of 1' );
		await expect( live.locator( '.modal-kit-tile__note' ) ).toHaveClass(
			/is-alert/
		);
		await expect(
			page.locator( '.modal-kit-tile' ).nth( 1 )
		).toContainText( 'nothing counted while paused' );

		await banner.getByRole( 'button', { name: 'Resume all now' } ).click();
		await expect( banner ).toBeHidden();
		await expect( bar ).toBeHidden();
		await expect( page.getByLabel( 'Modals on' ) ).toBeVisible();
	} );

	test( 'visitors see no modal while paused; a preview still shows it', async ( {
		page,
		requestUtils,
	} ) => {
		expect( await printed( page ) ).toBe( true );

		await requestUtils.rest( {
			path: '/modal-kit/v1/pause',
			method: 'POST',
			data: { reason: '' },
		} );

		expect( await printed( page ) ).toBe( false );
		await expect(
			page.locator( '#wp-admin-bar-modal-kit-paused' )
		).toBeVisible();
		expect( await printed( page, `/?modal=preview` ) ).toBe( true );

		await resume( requestUtils );
		expect( await printed( page ) ).toBe( true );
		await expect(
			page.locator( '#wp-admin-bar-modal-kit-paused' )
		).toHaveCount( 0 );
	} );

	test( 'Settings → Tools pauses, resumes and keeps a history', async ( {
		admin,
		page,
	} ) => {
		await admin.visitAdminPage( SETTINGS[ 0 ], `${ SETTINGS[ 1 ] }#tools` );

		const card = page.locator( '#modal-kit-card-pause' );
		await expect( card ).toContainText( 'Modals are showing.' );

		await card.getByRole( 'button', { name: 'Pause all…' } ).click();
		const dialog = page.getByRole( 'dialog', {
			name: 'Pause all modals?',
		} );
		await dialog.getByLabel( 'Reason (optional)' ).fill( 'Launch day' );
		// The automatic resume is chosen at first.
		await expect(
			dialog.getByLabel( 'Automatically at a set time' )
		).toBeChecked();
		await dialog.getByLabel( 'When I turn them back on' ).check();
		await expect( dialog.getByLabel( 'Resume at' ) ).toHaveCount( 0 );
		await dialog
			.getByRole( 'button', { name: 'Pause all modals' } )
			.click();

		// The banner at the top and the card agree.
		await expect(
			page.getByRole( 'region', { name: 'Modals paused' } )
		).toBeVisible();
		await expect( card ).toContainText(
			'Modals stay off until someone resumes them.'
		);
		await expect(
			card.locator( '.modal-kit-pause-history' )
		).toContainText( 'for “Launch day”' );

		await card.getByRole( 'button', { name: 'Resume all now' } ).click();
		await expect( card ).toContainText( 'Modals are showing.' );
		await expect(
			page.getByRole( 'region', { name: 'Modals paused' } )
		).toBeHidden();
		await expect(
			card.locator( '.modal-kit-pause-history li' ).first()
		).toContainText( 'Resumed by' );
	} );

	test( 'other Modal Kit screens show a banner that resumes', async ( {
		admin,
		page,
		requestUtils,
	} ) => {
		await requestUtils.rest( {
			path: '/modal-kit/v1/pause',
			method: 'POST',
			data: { reason: 'Checkout bug' },
		} );

		await admin.visitAdminPage( 'edit.php', 'post_type=mk_modal' );

		const notice = page.locator( '#modal-kit-paused-notice' );
		await expect( notice ).toContainText( 'for “Checkout bug”' );
		await notice.getByRole( 'button', { name: 'Resume all now' } ).click();

		await expect( page ).toHaveURL( /post_type=mk_modal/ );
		await expect( notice ).toHaveCount( 0 );

		// Not on other screens.
		await requestUtils.rest( {
			path: '/modal-kit/v1/pause',
			method: 'POST',
			data: {},
		} );
		await admin.visitAdminPage( 'edit.php' );
		await expect( page.locator( '#modal-kit-paused-notice' ) ).toHaveCount(
			0
		);
		await expect(
			page.locator( '#wp-admin-bar-modal-kit-paused' )
		).toBeVisible();
	} );

	test( 'the command palette pauses and resumes', async ( {
		admin,
		page,
	} ) => {
		await admin.visitAdminPage( ...DASHBOARD );

		const palette = async ( command ) => {
			await page.keyboard.press( 'ControlOrMeta+k' );
			const search = page.getByRole( 'combobox', {
				name: 'Search commands and settings',
			} );
			await search.fill( command );
			await page
				.getByRole( 'option' )
				.filter( { hasText: command } )
				.click();
		};

		await palette( 'Modal Kit: Pause all modals' );

		const dialog = page.getByRole( 'dialog', {
			name: 'Pause all modals?',
		} );
		await expect( dialog ).toContainText( '1 live modal' );
		await dialog
			.getByRole( 'button', { name: 'Pause all modals' } )
			.click();

		// Modal Kit's screens reload to show the new state.
		await expect(
			page.getByRole( 'region', { name: 'Modals paused' } )
		).toBeVisible();

		await palette( 'Modal Kit: Resume all modals' );
		await expect(
			page.getByRole( 'region', { name: 'Modals paused' } )
		).toBeHidden();
	} );

	test( 'a modal’s editor says modals are paused, and resumes them', async ( {
		admin,
		page,
		requestUtils,
	} ) => {
		await requestUtils.rest( {
			path: '/modal-kit/v1/pause',
			method: 'POST',
			data: {},
		} );
		await newBlankModal( admin, page );

		const notice = page
			// WordPress 7.2 draws editor notices with its own markup.
			.locator( '.components-notice, .notices-inline-notices__notice' )
			.filter( { hasText: 'All modals are paused' } );
		await expect( notice ).toContainText( 'Previews still work.' );
		await notice.getByRole( 'button', { name: 'Resume all now' } ).click();
		await expect( notice ).toHaveCount( 0 );
		await expect(
			page
				.locator( '.components-snackbar' )
				.filter( { hasText: 'Modals are showing again.' } )
		).toBeVisible();
	} );
} );
