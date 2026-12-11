/**
 * Settings → Access: what each box lets a role do, in a real browser, for
 * a WooCommerce shop manager.
 */
const { test, expect } = require( '@wordpress/e2e-test-utils-playwright' );

const LIST = 'edit.php';
const SETTINGS = 'post_type=mk_modal&page=modal-kit-settings';
const DASHBOARD = 'post_type=mk_modal&page=modal-kit-dashboard';
const VIEW = 'mk_view_dashboard';
const EDIT = 'mk_edit_modals';
const PUBLISH = 'mk_publish_modals';
const MANAGE = 'mk_manage_settings';
const PASSWORD = 'shop-manager-e2e-password';

test.describe( 'Access', () => {
	let original = {};
	let user;
	let general;

	/**
	 * Saves what roles may do, as an administrator.
	 *
	 * @param {Object} requestUtils e2e request utils.
	 * @param {Object} roles        Role name => capabilities.
	 * @return {Promise<Object>} The new state.
	 */
	const setAccess = ( requestUtils, roles ) =>
		requestUtils.rest( {
			path: '/modal-kit/v1/access',
			method: 'POST',
			data: { roles },
		} );

	test.beforeAll( async ( { requestUtils } ) => {
		const state = await requestUtils.rest( {
			path: '/modal-kit/v1/access',
		} );

		for ( const role of state.roles ) {
			if ( ! role.locked ) {
				original[ role.name ] = Object.keys( role.caps ).filter(
					( cap ) => role.caps[ cap ]
				);
			}
		}

		// Put back as it was: gone if it wasn't stored, else its value.
		const raw = (
			await requestUtils.rest( {
				path: '/modal-kit-e2e/v1/option/modal_kit_general',
			} )
		).raw;
		general =
			raw === null
				? null
				: (
						await requestUtils.rest( {
							path: '/modal-kit/v1/settings',
						} )
					).modal_kit_general;

		user = await requestUtils.createUser( {
			username: 'mk-shop-manager',
			email: 'mk-shop-manager@example.com',
			password: PASSWORD,
			roles: [ 'shop_manager' ],
		} );
	} );

	test.afterAll( async ( { requestUtils } ) => {
		await setAccess( requestUtils, original );
		original = {};

		await requestUtils.rest( {
			path: '/modal-kit-e2e/v1/option/modal_kit_general',
			method: general === null ? 'DELETE' : 'POST',
			...( general !== null && {
				data: { value: JSON.stringify( general ) },
			} ),
		} );

		if ( user ) {
			await requestUtils.rest( {
				path: `/wp/v2/users/${ user.id }`,
				method: 'DELETE',
				params: { force: true, reassign: 1 },
			} );
		}
	} );

	/**
	 * A browser page logged in as the shop manager.
	 *
	 * @param {Object} browser Playwright browser.
	 * @param {string} baseURL Site address.
	 * @return {Promise<Object>} { page, context }.
	 */
	async function asShopManager( browser, baseURL ) {
		const context = await browser.newContext( {
			baseURL,
			storageState: { cookies: [], origins: [] },
		} );
		const page = await context.newPage();

		await page.goto( '/wp-login.php' );
		await page.locator( '#user_login' ).fill( 'mk-shop-manager' );
		await page.locator( '#user_pass' ).fill( PASSWORD );
		await page.locator( '#wp-submit' ).click();
		await page.waitForURL( /wp-admin/ );

		return { page, context };
	}

	const refused = ( page ) =>
		expect( page.locator( 'body' ) ).toContainText(
			/Sorry, you are not allowed/
		);

	test( 'a Shop manager given only “See Dashboard & results” opens the Dashboard and nothing else', async ( {
		browser,
		baseURL,
		requestUtils,
	} ) => {
		await setAccess( requestUtils, { shop_manager: [ VIEW ] } );
		const { page, context } = await asShopManager( browser, baseURL );

		await page.goto( `/wp-admin/${ LIST }?${ DASHBOARD }` );
		await expect( page.locator( '#modal-kit-dashboard' ) ).toBeVisible();

		for ( const path of [
			`/wp-admin/${ LIST }?post_type=mk_modal`,
			'/wp-admin/post-new.php?post_type=mk_modal',
			`/wp-admin/${ LIST }?${ SETTINGS }`,
		] ) {
			await page.goto( path );
			await refused( page );
		}

		await context.close();
	} );

	test( 'the Access section: administrators keep everything, Publish brings Edit, saving', async ( {
		admin,
		page,
		requestUtils,
	} ) => {
		await setAccess( requestUtils, { shop_manager: [] } );
		await admin.visitAdminPage( LIST, `${ SETTINGS }#access` );

		const card = page.locator( '#modal-kit-card-access' );
		await expect(
			card.getByRole( 'heading', { name: 'Who can do what' } )
		).toBeVisible();

		const box = ( cap, role ) =>
			card.getByRole( 'checkbox', { name: `${ cap } for ${ role }` } );

		for ( const cap of [
			'See Dashboard & results',
			'Create & edit modals',
			'Publish modals',
			'Pause all',
			'Change settings',
		] ) {
			await expect( box( cap, 'Administrator' ) ).toBeChecked();
			await expect( box( cap, 'Administrator' ) ).toBeDisabled();
		}
		await expect(
			card.getByText( 'Always has every permission' )
		).toBeVisible();

		// Authors can't edit others' posts, so they can't publish modals.
		await expect( box( 'Publish modals', 'Author' ) ).toBeDisabled();
		await expect(
			card.getByText( 'Needs edit_others_posts' ).first()
		).toBeVisible();

		// No button of its own: the page's save bar saves the boxes.
		await expect(
			card.getByRole( 'button', { name: 'Save changes' } )
		).toHaveCount( 0 );
		const bar = page.getByRole( 'region', { name: 'Unsaved changes' } );
		await expect( bar ).toHaveCount( 0 );

		await box( 'Publish modals', 'Shop manager' ).check();
		await expect(
			box( 'Create & edit modals', 'Shop manager' )
		).toBeChecked();
		await expect( bar ).toContainText( '2 unsaved changes in Access' );

		await box( 'Create & edit modals', 'Shop manager' ).uncheck();
		await expect(
			box( 'Publish modals', 'Shop manager' )
		).not.toBeChecked();
		// Back as saved.
		await expect( bar ).toHaveCount( 0 );

		// Discard puts the boxes back.
		await box( 'Pause all', 'Shop manager' ).check();
		await bar.getByRole( 'button', { name: 'Discard' } ).click();
		await expect( box( 'Pause all', 'Shop manager' ) ).not.toBeChecked();

		await box( 'Create & edit modals', 'Shop manager' ).check();
		await expect(
			card.locator( '.modal-kit-access__summary' )
		).toContainText( /Can draft modals: .*Shop manager/ );
		// Phones show the sections as a select instead of links.
		const sections = page.getByRole( 'navigation', {
			name: 'Settings sections',
		} );
		await expect(
			sections
				.locator( 'a[href="#access"]' )
				.getByRole( 'img', { name: 'Unsaved changes' } )
				.or(
					sections.getByRole( 'option', {
						name: 'Access (unsaved)',
					} )
				)
		).toHaveCount( 1 );

		await bar.getByRole( 'button', { name: 'Save changes' } ).click();
		await expect(
			page
				.locator( '.modal-kit-settings__notice' )
				.getByText( 'Settings saved.' )
		).toBeVisible();
		await expect( bar ).toHaveCount( 0 );

		const state = await requestUtils.rest( {
			path: '/modal-kit/v1/access',
		} );
		const shop = state.roles.find(
			( role ) => role.name === 'shop_manager'
		);
		expect( shop.caps[ EDIT ] ).toBe( true );
		expect( shop.caps[ PUBLISH ] ).toBe( false );
		expect( shop.caps[ VIEW ] ).toBe( false );
	} );

	test( 'a Shop manager who can change settings saves them, without the parts for administrators', async ( {
		browser,
		baseURL,
		requestUtils,
		isMobile,
	} ) => {
		await setAccess( requestUtils, { shop_manager: [ MANAGE ] } );
		const { page, context } = await asShopManager( browser, baseURL );

		await page.goto( `/wp-admin/${ LIST }?${ SETTINGS }#general` );
		const nav = page.getByRole( 'navigation', {
			name: 'Settings sections',
		} );
		// Links above phone size, a select below: both list the same.
		await expect(
			isMobile
				? nav.getByRole( 'combobox', { name: 'Section' } )
				: nav.locator( 'a[href="#access"]' )
		).toBeVisible();
		await expect( nav.locator( 'a[href="#access"]' ) ).toHaveCount( 1 );
		await expect( nav.locator( 'a[href="#updates"]' ) ).toHaveCount( 0 );
		await expect( nav.locator( 'option[value="access"]' ) ).toHaveCount(
			1
		);
		await expect( nav.locator( 'option[value="updates"]' ) ).toHaveCount(
			0
		);

		await page.locator( '#modal-kit-row-limit select' ).selectOption( '3' );
		await page.getByRole( 'button', { name: 'Save Changes' } ).click();
		await expect(
			page
				.locator( '.modal-kit-settings__notice' )
				.getByText( 'Settings saved.' )
		).toBeVisible();

		const stored = await requestUtils.rest( {
			path: '/modal-kit/v1/settings',
		} );
		expect( stored.modal_kit_general.autoOpenLimit ).toBe( 3 );

		if ( isMobile ) {
			await nav
				.getByRole( 'combobox', { name: 'Section' } )
				.selectOption( 'tools' );
		} else {
			await nav.locator( 'a[href="#tools"]' ).click();
		}
		await expect( page.locator( '#modal-kit-row-seen' ) ).toBeVisible();
		// Pausing needs its own box.
		for ( const row of [
			'pause-all',
			'export',
			'import',
			'wizard',
			'uninstall',
		] ) {
			await expect(
				page.locator( `#modal-kit-row-${ row }` )
			).toHaveCount( 0 );
		}

		await context.close();
	} );
} );
