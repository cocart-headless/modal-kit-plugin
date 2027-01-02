/**
 * Needs a look, Coming up and Where they're seen on the Dashboard, the
 * Problem checks card in Settings, and the modal sidebar's "Can show
 * alongside other modals".
 */
const { test, expect } = require( '@wordpress/e2e-test-utils-playwright' );
const {
	createModal,
	deleteAllModals,
	setSettings,
} = require( './utils/modals' );

const DASHBOARD = [ 'edit.php', 'post_type=mk_modal&page=modal-kit-dashboard' ];
const ON_LOAD = { triggers: [ { type: 'load', delay: 0 } ] };

/**
 * A day from today as the schedule stores it (UTC).
 *
 * @param {number} days Days from now.
 * @return {string} ISO date.
 */
const inDays = ( days ) =>
	new Date( Date.now() + days * 86400000 ).toISOString().slice( 0, 19 ) + 'Z';

/**
 * Clears the stored check results.
 *
 * @param {Object} requestUtils e2e request utils.
 * @return {Promise} Request.
 */
const checkNow = ( requestUtils ) =>
	requestUtils.rest( { path: '/modal-kit/v1/health/check', method: 'POST' } );

test.describe( 'Needs a look and Coming up', () => {
	test.beforeEach( async ( { requestUtils } ) => {
		await deleteAllModals( requestUtils );
		await requestUtils.rest( {
			path: '/modal-kit/v1/dashboard/layout',
			method: 'POST',
			data: { layout: {} },
		} );
		await setSettings( requestUtils, 'health_settings', {
			hourly: true,
			checks: {},
		} );
		await setSettings( requestUtils, 'general', {} );
	} );

	test.afterAll( async ( { requestUtils } ) => {
		await deleteAllModals( requestUtils );
		await checkNow( requestUtils );
	} );

	test( 'an overlap is fixed with one click and undone', async ( {
		admin,
		page,
		requestUtils,
	} ) => {
		await createModal( requestUtils, {
			slug: 'autumn-sale',
			title: 'Autumn sale',
			meta: ON_LOAD,
		} );
		const bar = await createModal( requestUtils, {
			slug: 'holiday-hours',
			title: 'Holiday hours',
			attributes: { modalLayout: 'bar', position: 'top' },
			meta: ON_LOAD,
		} );
		await checkNow( requestUtils );

		await admin.visitAdminPage( ...DASHBOARD );

		const panel = page.locator( '#modal-kit-panel-needs-look' );
		await expect(
			panel.getByRole( 'heading', { name: 'Needs a look', level: 2 } )
		).toBeVisible();
		await expect( panel ).toContainText(
			/Checked (just now|1 minute ago)/
		);
		const problem = panel.getByRole( 'listitem' ).filter( {
			hasText: 'Two modals open by themselves on every page',
		} );
		await expect( problem ).toContainText(
			'Autumn sale and Holiday hours both wait to open there'
		);
		await expect( panel.locator( '.modal-kit-health__count' ) ).toHaveText(
			'1warning'
		);

		await problem
			.getByRole( 'button', { name: 'Let Holiday hours show too' } )
			.click();

		const fixed = panel.locator( '.modal-kit-health__fixed' );
		await expect( fixed ).toContainText(
			'Holiday hours now shows alongside other modals.'
		);
		await expect( problem ).toBeHidden();
		const saved = await requestUtils.rest( {
			path: `/wp/v2/mk_modal/${ bar.id }`,
			params: { context: 'edit' },
		} );
		expect( saved.meta._modal_kit_allow_concurrent ).toBe( true );

		await fixed.getByRole( 'button', { name: 'Undo' } ).click();
		await expect( fixed ).toBeHidden();
		await expect(
			panel.getByRole( 'listitem' ).filter( {
				hasText: 'Two modals open by themselves',
			} )
		).toBeVisible();
	} );

	test( 'Check now runs the checks again', async ( {
		admin,
		page,
		requestUtils,
	} ) => {
		// Opens only from links: nothing to look at.
		await createModal( requestUtils, {
			slug: 'size-guide',
			title: 'Size guide',
		} );
		await checkNow( requestUtils );
		await admin.visitAdminPage( ...DASHBOARD );

		const panel = page.locator( '#modal-kit-panel-needs-look' );
		await expect( panel ).toContainText( 'Nothing needs a look.' );

		await createModal( requestUtils, {
			slug: 'autumn-sale',
			title: 'Autumn sale',
			meta: ON_LOAD,
		} );
		await createModal( requestUtils, {
			slug: 'welcome',
			title: 'Welcome offer',
			meta: ON_LOAD,
		} );
		await panel.getByRole( 'button', { name: 'Check now' } ).click();

		await expect(
			panel.getByRole( 'listitem' ).filter( {
				hasText: 'Two modals open by themselves',
			} )
		).toBeVisible();
		// Neither can share the page: only the link is offered.
		await expect(
			panel.getByRole( 'link', { name: /Edit where .* shows/ } )
		).toBeVisible();
		await expect(
			panel.getByRole( 'button', { name: /show too/ } )
		).toHaveCount( 0 );
	} );

	test( 'times are in the site’s time zone', async ( {
		admin,
		page,
		requestUtils,
	} ) => {
		// A day ahead of most browsers.
		const zone = 'Pacific/Kiritimati';
		const before = await requestUtils.rest( { path: '/wp/v2/settings' } );
		const inZone = ( time, options ) =>
			new Intl.DateTimeFormat( 'en-CA', {
				timeZone: zone,
				...options,
			} ).format( time );
		await requestUtils.rest( {
			path: '/wp/v2/settings',
			method: 'POST',
			data: { timezone: zone },
		} );

		try {
			for ( const title of [ 'Autumn sale', 'Welcome offer' ] ) {
				await createModal( requestUtils, {
					slug: title.toLowerCase().replace( ' ', '-' ),
					title,
					meta: ON_LOAD,
				} );
			}
			const start = inDays( 2.1 );
			await createModal( requestUtils, {
				slug: 'gift-guide',
				title: 'Gift guide',
				meta: { rules: { schedule: { start, end: '' } } },
			} );
			await checkNow( requestUtils );
			await admin.visitAdminPage( ...DASHBOARD );

			const panel = page.locator( '#modal-kit-panel-needs-look' );
			const day = ( time ) =>
				Date.parse(
					inZone( time, {
						year: 'numeric',
						month: '2-digit',
						day: '2-digit',
					} )
				);
			const days =
				( day( new Date( start ) ) - day( Date.now() ) ) / 86400000;
			await expect(
				panel.locator( '.modal-kit-health__upcoming' )
			).toContainText( `· ${ days } days` );

			// Found in this hour there, or in the next if it has just turned.
			const hours = [ -60000, 0 ].map( ( ago ) =>
				inZone( Date.now() + ago, {
					hour: '2-digit',
					hourCycle: 'h23',
				} )
			);
			await expect(
				panel.locator( '.modal-kit-health__problem' ).first()
			).toContainText( new RegExp( `found (${ hours.join( '|' ) }):` ) );
		} finally {
			await requestUtils.rest( {
				path: '/wp/v2/settings',
				method: 'POST',
				data: { timezone: before.timezone || 'UTC' },
			} );
		}
	} );

	test( 'Coming up shows whole names on a phone', async ( {
		admin,
		page,
		requestUtils,
	} ) => {
		for ( const title of [
			'The monthly letter for members',
			'Donaudampfschifffahrtsgesellschaft',
		] ) {
			await createModal( requestUtils, {
				slug: title.slice( 0, 5 ).trim().toLowerCase(),
				title,
				meta: ON_LOAD,
			} );
		}
		await checkNow( requestUtils );
		await page.setViewportSize( { width: 390, height: 844 } );
		await admin.visitAdminPage( ...DASHBOARD );

		const names = page.locator( '.modal-kit-timeline__name' );
		await expect( names ).toHaveCount( 2 );
		for ( const name of await names.all() ) {
			await name.scrollIntoViewIfNeeded();
			const cut = await name.evaluate( ( el ) => ( {
				x: el.scrollWidth - el.clientWidth,
				y: el.scrollHeight - el.clientHeight,
			} ) );
			expect( cut.x ).toBeLessThanOrEqual( 1 );
			expect( cut.y ).toBeLessThanOrEqual( 1 );
			expect(
				( await name.boundingBox() ).height
			).toBeGreaterThanOrEqual( 44 );
		}
		if ( process.env.SHOTS ) {
			await page
				.locator( '#modal-kit-panel-coming-up' )
				.screenshot( { path: `${ process.env.SHOTS }/coming-up.png` } );
		}
	} );

	test( 'Coming up shows the schedule and its overlap', async ( {
		admin,
		page,
		requestUtils,
	} ) => {
		await createModal( requestUtils, {
			slug: 'gift-guide',
			title: 'Christmas gift guide',
			meta: {
				...ON_LOAD,
				rules: { schedule: { start: inDays( 7 ), end: inDays( 21 ) } },
			},
		} );
		await createModal( requestUtils, {
			slug: 'holiday-hours',
			title: 'Holiday hours',
			attributes: { modalLayout: 'bar', position: 'top' },
			meta: {
				...ON_LOAD,
				rules: { schedule: { start: inDays( 17 ), end: '' } },
			},
		} );
		await requestUtils.rest( {
			path: '/wp/v2/mk_modal',
			method: 'POST',
			data: {
				title: 'Black Friday',
				status: 'draft',
				content:
					'<!-- wp:modal-kit/modal --><!-- wp:paragraph --><p>Hi</p><!-- /wp:paragraph --><!-- /wp:modal-kit/modal -->',
			},
		} );
		await checkNow( requestUtils );

		await admin.visitAdminPage( ...DASHBOARD );

		const panel = page.locator( '#modal-kit-panel-coming-up' );
		await expect( panel ).toContainText( 'Next 30 days' );
		await expect( panel ).toContainText( /Today, / );

		const rows = panel.locator( '.modal-kit-timeline__row' );
		await expect( rows ).toHaveCount( 3 );
		await expect(
			rows.filter( { hasText: 'Black Friday' } )
		).toContainText( 'Draft · no dates set' );
		await expect(
			rows.filter( { hasText: 'Holiday hours' } )
		).toContainText( '· Bar' );

		const overlap = panel.locator( '.modal-kit-timeline__overlap' );
		await expect( overlap ).toContainText(
			'Christmas gift guide and Holiday hours both wait to open on every page'
		);
		await expect(
			panel.locator( '.modal-kit-timeline__note' )
		).toBeVisible();

		await overlap
			.getByRole( 'button', { name: 'Let Holiday hours show too' } )
			.click();

		await expect( overlap ).toBeHidden();
		await expect(
			panel.locator( '.modal-kit-timeline__done' )
		).toContainText( 'Holiday hours can now show alongside other modals.' );
		// The same overlap isn't listed in Needs a look either.
		await expect(
			page
				.locator( '#modal-kit-panel-needs-look' )
				.locator( '.modal-kit-health__problem' )
		).toHaveCount( 0 );

		await panel
			.locator( '.modal-kit-timeline__done' )
			.getByRole( 'button', { name: 'Undo' } )
			.click();
		await expect( overlap ).toBeVisible();
	} );
} );

test.describe( 'Where they’re seen', () => {
	test.beforeEach( async ( { requestUtils } ) => {
		await deleteAllModals( requestUtils );
	} );

	test.afterAll( async ( { requestUtils } ) => {
		await deleteAllModals( requestUtils );
	} );

	test( 'the split by device and each modal’s click rate', async ( {
		admin,
		page,
		requestUtils,
	} ) => {
		const sale = await createModal( requestUtils, {
			slug: 'autumn-sale',
			title: 'Autumn sale',
		} );
		const events = ( type, device, times ) =>
			Array( times ).fill( { type, modal: sale.id, device } );

		await requestUtils.rest( {
			path: '/modal-kit/v1/events',
			method: 'POST',
			data: {
				events: [
					...events( 'shown', 'mobile', 6 ),
					...events( 'shown', 'desktop', 3 ),
					...events( 'shown', 'tablet', 1 ),
					...events( 'click', 'desktop', 1 ),
				],
			},
		} );

		await admin.visitAdminPage( ...DASHBOARD );

		const panel = page.locator( '#modal-kit-panel-devices' );
		await expect(
			panel.getByRole( 'heading', { name: 'Where they’re seen' } )
		).toBeVisible();
		await expect(
			panel.locator( '.modal-kit-devices__legend' )
		).toHaveText( /Mobile 60%.*Desktop 30%.*Tablet 10%/ );
		const row = panel.getByRole( 'row', { name: /Autumn sale/ } );
		await expect( row ).toContainText( '0% on mobile' );
		await expect( row ).toContainText( '33% on desktop' );
		await expect(
			row.getByRole( 'img', { name: 'Mobile 6, Desktop 3, Tablet 1' } )
		).toBeVisible();
	} );
} );

test.describe( 'Settings → Dashboard → Problem checks', () => {
	test.afterAll( async ( { requestUtils } ) => {
		await setSettings( requestUtils, 'health_settings', {
			hourly: true,
			checks: {},
		} );
	} );

	test( 'the schedule and which checks run are saved', async ( {
		admin,
		page,
		requestUtils,
	} ) => {
		await setSettings( requestUtils, 'health_settings', {
			hourly: true,
			checks: {},
		} );
		await admin.visitAdminPage(
			'edit.php',
			'post_type=mk_modal&page=modal-kit-settings#dashboard'
		);

		const card = page.locator( '#modal-kit-card-health' );
		await expect(
			card.getByRole( 'heading', { name: 'Problem checks' } )
		).toBeVisible();
		await card
			.getByRole( 'checkbox', { name: 'Check every hour' } )
			.uncheck();
		await card.getByRole( 'checkbox', { name: 'Broken links' } ).uncheck();
		await expect(
			card.getByRole( 'checkbox', { name: 'Overlapping modals' } )
		).toBeChecked();

		await page.getByRole( 'button', { name: 'Save Changes' } ).click();
		await expect(
			page
				.locator( '.modal-kit-settings__notice' )
				.getByText( 'Settings saved.' )
		).toBeVisible();

		const settings = await requestUtils.rest( { path: '/wp/v2/settings' } );
		expect( settings.modal_kit_health_settings.hourly ).toBe( false );
		expect(
			settings.modal_kit_health_settings.checks[ 'broken-link' ]
		).toBe( false );
	} );
} );

test.describe( 'Can show alongside other modals', () => {
	test.afterAll( async ( { requestUtils } ) => {
		await deleteAllModals( requestUtils );
	} );

	/**
	 * Opens the Modal tab's How often it shows panel.
	 *
	 * @param {Object} page   Playwright page.
	 * @param {Object} editor e2e editor utils.
	 * @return {Promise<Object>} The panel.
	 */
	async function howOften( page, editor ) {
		await editor.openDocumentSettingsSidebar();
		const sidebar = page.getByRole( 'region', { name: 'Editor settings' } );
		await sidebar.getByRole( 'tab', { name: 'Modal' } ).click();
		const toggle = sidebar.getByRole( 'button', {
			name: /^How often it shows/,
		} );

		if ( ( await toggle.getAttribute( 'aria-expanded' ) ) === 'false' ) {
			await toggle.click();
		}

		return toggle.locator(
			'xpath=ancestor::div[contains(@class, "components-panel__body")][1]'
		);
	}

	test( 'only a modal that leaves the page usable offers it', async ( {
		admin,
		editor,
		page,
		requestUtils,
	} ) => {
		const bar = await createModal( requestUtils, {
			slug: 'hours-bar',
			title: 'Hours bar',
			attributes: { modalLayout: 'bar', position: 'top' },
		} );
		const centered = await createModal( requestUtils, {
			slug: 'sale',
			title: 'Sale',
		} );
		const label = 'Can show alongside other modals';

		await admin.visitAdminPage(
			'post.php',
			`post=${ bar.id }&action=edit`
		);
		let panel = await howOften( page, editor );
		await panel.getByRole( 'checkbox', { name: label } ).check();
		// Published already: saving keeps it published.
		await page.evaluate( () =>
			window.wp.data.dispatch( 'core/editor' ).savePost()
		);

		await expect
			.poll( async () => {
				const saved = await requestUtils.rest( {
					path: `/wp/v2/mk_modal/${ bar.id }`,
					params: { context: 'edit' },
				} );

				return saved.meta._modal_kit_allow_concurrent;
			} )
			.toBe( true );

		await admin.visitAdminPage(
			'post.php',
			`post=${ centered.id }&action=edit`
		);
		panel = await howOften( page, editor );
		await expect(
			panel.getByRole( 'combobox', { name: 'Frequency' } )
		).toBeVisible();
		await expect(
			panel.getByRole( 'checkbox', { name: label } )
		).toHaveCount( 0 );
	} );
} );
