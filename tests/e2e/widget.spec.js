/**
 * Around the Dashboard: the WordPress Dashboard widget (with axe), the milestone
 * notice, and the command palette's add and edit commands.
 */
const { AxeBuilder } = require( '@axe-core/playwright' );
const { test, expect } = require( '@wordpress/e2e-test-utils-playwright' );
const {
	createModal,
	deleteAllModals,
	setSettings,
} = require( './utils/modals' );

const DASHBOARD = [ 'edit.php', 'post_type=mk_modal&page=modal-kit-dashboard' ];

/**
 * Removes some of the current user's meta.
 *
 * @param {Object} requestUtils e2e request utils.
 * @param {string} key          Meta key.
 * @return {Promise} Request.
 */
const forget = ( requestUtils, key ) =>
	requestUtils.rest( {
		path: `/modal-kit-e2e/v1/my-meta/${ key }`,
		method: 'DELETE',
	} );

/**
 * Sets or deletes an option through the e2e helper.
 *
 * @param {Object}  requestUtils e2e request utils.
 * @param {string}  name         Option name.
 * @param {boolean} [value]      Value, or nothing to delete it.
 * @return {Promise} Request.
 */
const option = ( requestUtils, name, value ) =>
	requestUtils.rest( {
		path: `/modal-kit-e2e/v1/option/${ name }`,
		method: value === undefined ? 'DELETE' : 'POST',
		...( value !== undefined && {
			data: { value: JSON.stringify( value ) },
		} ),
	} );

/**
 * Runs a command from the palette.
 *
 * @param {import('@playwright/test').Page} page   Page.
 * @param {string}                          search What to type.
 * @param {string}                          label  The command.
 * @return {Promise<void>}
 */
async function runCommand( page, search, label ) {
	await page.keyboard.press( 'ControlOrMeta+k' );
	await page
		.getByRole( 'combobox', { name: 'Search commands and settings' } )
		.fill( search );
	await page.getByRole( 'option' ).filter( { hasText: label } ).click();
}

test.describe( 'Around the Dashboard', () => {
	test.beforeEach( async ( { requestUtils } ) => {
		await deleteAllModals( requestUtils );
	} );

	test.afterAll( async ( { requestUtils } ) => {
		await deleteAllModals( requestUtils );
		await forget( requestUtils, 'modal_kit_widget' );
		await forget( requestUtils, 'metaboxhidden_dashboard' );
		await forget( requestUtils, 'modal_kit_milestones' );
		await option( requestUtils, 'modal_kit_e2e_milestones' );
		await setSettings( requestUtils, 'dashboard_settings', {} );
	} );

	test( 'the WordPress Dashboard widget is off until turned on', async ( {
		admin,
		page,
		requestUtils,
	} ) => {
		await forget( requestUtils, 'modal_kit_widget' );
		await forget( requestUtils, 'metaboxhidden_dashboard' );
		await createModal( requestUtils, {
			slug: 'widget-sale',
			title: 'Widget sale',
		} );

		await admin.visitAdminPage( 'index.php' );

		const widget = page.locator( '#modal_kit' );
		await expect( widget ).toBeHidden();

		await page.getByRole( 'button', { name: 'Screen Options' } ).click();
		const box = page.getByRole( 'checkbox', { name: 'Modal Kit' } );
		await expect( box ).not.toBeChecked();

		const saved = page.waitForResponse( ( response ) =>
			response.url().includes( 'admin-ajax.php' )
		);
		await box.check();
		await saved;
		await expect( widget ).toBeVisible();
		const { violations } = await new AxeBuilder( { page } )
			.include( '#modal_kit' )
			.analyze();
		expect( violations ).toEqual( [] );
		await expect( widget ).toContainText( 'live' );
		await expect(
			widget.getByRole( 'link', { name: 'Open Dashboard' } )
		).toBeVisible();

		// Remembered.
		await page.reload();
		await expect( widget ).toBeVisible();

		// Not offered once Settings says so.
		await setSettings( requestUtils, 'dashboard_settings', {
			widget: 'off',
		} );
		await page.reload();
		await expect( widget ).toHaveCount( 0 );
		await page.getByRole( 'button', { name: 'Screen Options' } ).click();
		await expect(
			page.getByRole( 'checkbox', { name: 'Modal Kit' } )
		).toHaveCount( 0 );
	} );

	test( 'the first live modal gets a milestone, until dismissed', async ( {
		admin,
		page,
		requestUtils,
	} ) => {
		await option( requestUtils, 'modal_kit_e2e_milestones', true );
		await option( requestUtils, 'modal_kit_milestones_reached' );
		await forget( requestUtils, 'modal_kit_milestones' );
		await createModal( requestUtils, {
			slug: 'first-live',
			title: 'First live',
		} );

		await admin.visitAdminPage( ...DASHBOARD );

		const notice = page.getByRole( 'region', { name: 'Milestone' } );
		await expect( notice ).toContainText( 'Your first modal is live' );
		await expect( notice ).toContainText( 'First live is published.' );
		await expect(
			notice.getByRole( 'link', { name: 'View it on your site' } )
		).toHaveAttribute( 'href', /modal=preview/ );

		const dismissed = page.waitForResponse( ( response ) =>
			response.url().includes( '/dashboard/milestones/first-live' )
		);
		await notice
			.getByRole( 'button', { name: 'Dismiss this milestone' } )
			.click();
		await dismissed;
		await expect( notice ).toHaveCount( 0 );

		await page.reload();
		await expect(
			page.getByRole( 'heading', { name: 'Dashboard', level: 1 } )
		).toBeVisible();
		await expect( notice ).toHaveCount( 0 );
	} );

	test( 'the command palette adds a modal and finds one to edit', async ( {
		admin,
		page,
		requestUtils,
	} ) => {
		const modal = await createModal( requestUtils, {
			slug: 'palette-sale',
			title: 'Palette sale',
		} );

		await admin.visitAdminPage( 'index.php' );

		await runCommand( page, 'Palette sale', 'Edit modal: Palette sale' );
		await expect( page ).toHaveURL(
			new RegExp( `post\\.php\\?action=edit&post=${ modal.id }` )
		);

		await admin.visitAdminPage( 'index.php' );
		await runCommand(
			page,
			'Modal Kit: Add new modal',
			'Modal Kit: Add new modal'
		);
		await expect( page ).toHaveURL( /post-new\.php\?post_type=mk_modal/ );
	} );
} );
