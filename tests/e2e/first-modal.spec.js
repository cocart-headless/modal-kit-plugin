/**
 * All Modals before the first modal: one template suggested for the site,
 * in place of the empty table.
 */
const { test, expect } = require( '@wordpress/e2e-test-utils-playwright' );
const { AxeBuilder } = require( '@axe-core/playwright' );
const { createModal, deleteAllModals } = require( './utils/modals' );

const LIST = [ 'edit.php', 'post_type=mk_modal' ];

test.describe( 'First modal', () => {
	test.beforeEach( async ( { requestUtils } ) => {
		await deleteAllModals( requestUtils );
	} );

	test.afterAll( async ( { requestUtils } ) => {
		await deleteAllModals( requestUtils );
	} );

	test( 'suggests a template and opens it in the editor', async ( {
		admin,
		page,
	} ) => {
		await admin.visitAdminPage( ...LIST );

		const card = page.locator( '.modal-kit-first' );
		await expect(
			card.getByRole( 'heading', {
				name: 'Your first modal, picked for your site',
			} )
		).toBeVisible();
		// No newsletter plugin or WooCommerce on the test site.
		await expect( card ).toContainText(
			'We’d start with an announcement.'
		);
		await expect( card ).toContainText( 'Event announcement' );
		await expect( page.locator( '.wp-list-table' ) ).toBeHidden();

		const { violations } = await new AxeBuilder( { page } )
			.include( '.modal-kit-first' )
			.analyze();
		expect( violations ).toEqual( [] );

		await expect(
			card.getByRole( 'link', { name: 'Browse all templates' } )
		).toHaveAttribute( 'href', /post-new\.php\?post_type=mk_modal$/ );
		await expect(
			card.getByRole( 'link', { name: 'Start blank' } )
		).toHaveAttribute( 'href', /mk_pattern=blank/ );

		await card.getByRole( 'link', { name: 'Use this template' } ).click();
		await expect( page ).toHaveURL(
			/mk_pattern=modal-kit%2Fevent-announcement/
		);
		await expect(
			page
				.frameLocator( 'iframe[name="editor-canvas"]' )
				.locator( '.wp-block-modal-kit-modal' )
				.first()
		).toBeAttached( { timeout: 20000 } );
	} );

	test( 'the list is back once there is a modal', async ( {
		admin,
		page,
		requestUtils,
	} ) => {
		await createModal( requestUtils, { slug: 'first-modal-list' } );
		await admin.visitAdminPage( ...LIST );

		await expect( page.locator( '.wp-list-table' ) ).toBeVisible();
		await expect( page.locator( '.modal-kit-first' ) ).toHaveCount( 0 );
	} );
} );
