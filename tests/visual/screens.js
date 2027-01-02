/**
 * Every screen, at 1280 × 900 and 390 × 844, saved as
 * {VISUAL_OUT}/{desktop|phone}/{screen}.png. Screens a set-up doesn't have
 * (a Pro page without Pro, a page that is new in a later release) are
 * skipped and listed in {VISUAL_OUT}/missing.json.
 *
 * Steady pictures: the browser's clock is fixed at 10:00 UTC on the day the
 * site was seeded (the fixture's counts are relative to that day), motion is
 * reduced, fonts and loading states finish first, and anything that changes
 * between runs is masked.
 */
const fs = require( 'fs' );
const path = require( 'path' );
const { test } = require( '@playwright/test' );

const OUT = process.env.VISUAL_OUT;
const FIXTURE = require( './data/fixture.json' );

const VIEWPORTS = {
	desktop: { width: 1280, height: 900 },
	phone: { width: 390, height: 844 },
};

const LIST = '/wp-admin/edit.php?post_type=mk_modal';

/**
 * Admin screens. `optional`: not every set-up has it.
 */
const ADMIN = [
	{ id: 'admin-modals', url: LIST },
	{
		id: 'admin-dashboard',
		url: `${ LIST }&page=modal-kit-dashboard`,
		optional: true,
	},
	{
		id: 'admin-results',
		url: `${ LIST }&page=modal-kit-results`,
		optional: true,
	},
	{
		id: 'admin-ab-tests',
		url: `${ LIST }&page=modal-kit-tests`,
		optional: true,
	},
	{
		id: 'admin-submissions',
		url: `${ LIST }&page=modal-kit-submissions`,
		optional: true,
	},
	{ id: 'admin-setup', url: '/wp-admin/admin.php?page=modal-kit-setup' },
	{ id: 'wp-dashboard', url: '/wp-admin/index.php' },
];

const SETTINGS = `${ LIST }&page=modal-kit-settings`;

/**
 * Editor screens: the starter chooser, a starter, and Start blank.
 */
const EDITOR = [
	{
		id: 'editor-chooser',
		url: '/wp-admin/post-new.php?post_type=mk_modal',
		chooser: true,
	},
	{
		id: 'editor-template',
		url: '/wp-admin/post-new.php?post_type=mk_modal&mk_pattern=modal-kit/discount-code',
	},
	{
		id: 'editor-blank',
		url: '/wp-admin/post-new.php?post_type=mk_modal&mk_pattern=blank',
	},
];

/**
 * Text that changes between runs, hidden before the picture.
 */
const MASKS = [
	'#wpfooter #footer-upgrade',
	'.modal-kit-mask',
	'[data-visual-mask]',
	'.mk-relative-time',
];

/**
 * Text that names the installed version, which every release changes.
 */
const MASK_TEXT = [
	/^Version \d+\.\d+\.\d+.* installed/,
	/^Modal Kit( Pro)? \d+\.\d+\.\d+$/,
];

/**
 * Static files served from disk, by extension.
 */
const STATIC_TYPES = {
	'.css': 'text/css',
	'.js': 'text/javascript',
	'.mjs': 'text/javascript',
	'.json': 'application/json',
	'.svg': 'image/svg+xml',
	'.png': 'image/png',
	'.jpg': 'image/jpeg',
	'.jpeg': 'image/jpeg',
	'.gif': 'image/gif',
	'.webp': 'image/webp',
	'.avif': 'image/avif',
	'.woff': 'font/woff',
	'.woff2': 'font/woff2',
	'.ttf': 'font/ttf',
};

const missing = [];
// Screens taken in this run.
const taken = [];

function file( viewport, id ) {
	return path.join( OUT, viewport, `${ id }.png` );
}

/**
 * Blocks outside requests and starts the page's clock at 10:00 UTC on the
 * seed day. Only `Date` moves:
 * Playwright's own clock also replaces `performance`, which the
 * Interactivity API reads while it starts.
 *
 * @param {import('@playwright/test').Page} page Page.
 */
async function fixClock( page ) {
	// Nothing from outside the site (avatars, video thumbnails, fonts from
	// other hosts): it would depend on the network.
	await page.route(
		( url ) => ! [ 'localhost', '127.0.0.1' ].includes( url.hostname ),
		( route ) => route.abort()
	);

	// The site's static files straight from disk: PHP's built-in server
	// answers one request at a time, and with dozens of frames (the canvas,
	// the starter previews and the page behind each) some stylesheets
	// arrived late or not at all. Fonts too: when frames fetched the same
	// variable font at once, Chromium sometimes drew text with another
	// instance of it.
	await page.route(
		( url ) =>
			[ 'localhost', '127.0.0.1' ].includes( url.hostname ) &&
			STATIC_TYPES[ path.extname( url.pathname ).toLowerCase() ],
		( route ) => {
			const root = process.env.VISUAL_PATH;
			const pathname = decodeURIComponent(
				new URL( route.request().url() ).pathname
			);
			const asset = root && path.resolve( root, `.${ pathname }` );

			if (
				! asset ||
				! asset.startsWith( path.resolve( root ) ) ||
				! fs.existsSync( asset ) ||
				! fs.statSync( asset ).isFile()
			) {
				return route.continue();
			}

			return route.fulfill( {
				status: 200,
				contentType:
					STATIC_TYPES[ path.extname( asset ).toLowerCase() ],
				headers: { 'access-control-allow-origin': '*' },
				body: fs.readFileSync( asset ),
			} );
		}
	);

	const day = new Date().toISOString().slice( 0, 10 );
	await page.addInitScript(
		( start ) => {
			const RealDate = Date;
			const offset = start - RealDate.now();

			function ShiftedDate( ...args ) {
				const now = new RealDate( RealDate.now() + offset );

				if ( ! new.target ) {
					return now.toString();
				}

				return args.length ? new RealDate( ...args ) : now;
			}

			ShiftedDate.prototype = RealDate.prototype;
			ShiftedDate.now = () => RealDate.now() + offset;
			ShiftedDate.parse = RealDate.parse;
			ShiftedDate.UTC = RealDate.UTC;

			Date = ShiftedDate;
		},
		Date.parse( `${ day }T10:00:00Z` )
	);
}

/**
 * Waits for fonts, spinners and skeletons, and for the network to settle.
 *
 * @param {import('@playwright/test').Page} page Page.
 */
async function settle( page ) {
	await page
		.waitForLoadState( 'networkidle', { timeout: 15000 } )
		.catch( () => {} );
	await page.evaluate( () => document.fonts.ready );
	await page
		.waitForFunction(
			() =>
				! document.querySelector(
					'.components-spinner, .modal-kit-skeleton, [aria-busy="true"]'
				),
			null,
			{ timeout: 20000 }
		)
		.catch( () => {} );
	await page.waitForTimeout( 300 );
}

/**
 * Loads every font face each frame declares. Frames (the editor canvas, the
 * starter previews) load a font only once text first uses it.
 *
 * @param {import('@playwright/test').Page} page Page.
 */
async function loadFonts( page ) {
	for ( const frame of page.frames() ) {
		await frame
			.evaluate( () =>
				Promise.race( [
					Promise.all(
						[ ...document.fonts ].map( ( face ) =>
							face.load().catch( () => {} )
						)
					).then( () => document.fonts.ready ),
					new Promise( ( done ) => setTimeout( done, 10000 ) ),
				] )
			)
			.catch( () => {} );
	}
}

async function shoot( page, viewport, id, options = {} ) {
	taken.push( `${ viewport }/${ id }` );
	await settle( page );

	const mask = [];
	for ( const selector of [ ...MASKS, ...( options.mask || [] ) ] ) {
		mask.push( page.locator( selector ) );
	}

	for ( const text of MASK_TEXT ) {
		mask.push( page.getByText( text ) );
	}

	const settings = {
		fullPage: options.fullPage !== false,
		animations: 'disabled',
		caret: 'hide',
		mask,
		maskColor: '#FF00FF',
	};

	// Screens that draw in steps (the starter previews, each a frame that
	// loads its own fonts) are taken once three pictures a second apart are
	// the same, loading every frame's fonts before each one.
	let picture = await page.screenshot( settings );
	let same = 0;
	for ( let tries = 0; options.steady && same < 2 && tries < 60; tries++ ) {
		await loadFonts( page );
		await page.waitForTimeout( 1000 );
		const next = await page.screenshot( settings );
		same = next.equals( picture ) ? same + 1 : 0;
		picture = next;
	}

	fs.mkdirSync( path.join( OUT, viewport ), { recursive: true } );
	fs.writeFileSync( file( viewport, id ), picture );
}

/**
 * Whether WordPress refused or doesn't know the page.
 *
 * @param {import('@playwright/test').Page} page Page.
 * @return {Promise<boolean>} Not there.
 */
async function notThere( page ) {
	const text = await page.locator( 'body' ).innerText();
	return /Sorry, you are not allowed to access this page|Cannot load modal-kit|The link you followed has expired/.test(
		text
	);
}

test.describe.configure( { mode: 'serial' } );

for ( const [ viewport, size ] of Object.entries( VIEWPORTS ) ) {
	test.describe( viewport, () => {
		test.use( { viewport: size } );

		test( `admin screens (${ viewport })`, async ( { page } ) => {
			await fixClock( page );

			for ( const screen of ADMIN ) {
				await page.goto( screen.url );

				if ( screen.optional && ( await notThere( page ) ) ) {
					missing.push( `${ viewport }/${ screen.id }` );
					continue;
				}

				await shoot( page, viewport, screen.id );
			}
		} );

		test( `settings sections (${ viewport })`, async ( { page } ) => {
			await fixClock( page );
			await page.setViewportSize( VIEWPORTS.desktop );
			await page.goto( SETTINGS );
			await settle( page );

			// Sections are links to #name in the section list.
			const sections = await page.evaluate( () =>
				[
					...document.querySelectorAll(
						'#modal-kit-settings nav a[href^="#"]'
					),
				]
					.map( ( link ) => link.getAttribute( 'href' ).slice( 1 ) )
					.filter( Boolean )
			);

			await page.setViewportSize( size );

			for ( const section of [ ...new Set( sections ) ] ) {
				await page.goto( 'about:blank' );
				await page.goto( `${ SETTINGS }#${ section }` );
				// The page is drawn by a script: wait for its controls.
				await page
					.locator(
						'#modal-kit-settings :is(button, input, select):visible'
					)
					.first()
					.waitFor( { timeout: 60000 } )
					.catch( () => {} );
				await shoot( page, viewport, `settings-${ section }` );
			}
		} );

		test( `style editor (${ viewport })`, async ( { page } ) => {
			await fixClock( page );
			await page.goto( `${ SETTINGS }#styles` );

			// Pro adds New style; without Pro there is no editor to show.
			const add = page.getByRole( 'button', { name: 'New style' } );
			const found = await add
				.waitFor( { timeout: 60000 } )
				.then( () => true )
				.catch( () => false );

			if ( ! found ) {
				missing.push( `${ viewport }/style-editor` );
				return;
			}

			await add.click();
			// The preview is a frame drawn in steps.
			await shoot( page, viewport, 'style-editor', { steady: true } );

			// The full-screen editor has tabs; the earlier one has none.
			const tabs = page
				.getByRole( 'dialog' )
				.first()
				.locator( '[role="tablist"] [role="tab"]' );

			for ( const name of [ 'Text', 'Shape', 'CSS' ] ) {
				const tab = tabs.filter( { hasText: name } );

				if ( await tab.count() ) {
					await tab.first().click();
					await shoot(
						page,
						viewport,
						`style-editor-${ name.toLowerCase() }`,
						{ steady: true }
					);
				}
			}
		} );

		test( `editor (${ viewport })`, async ( { page } ) => {
			await fixClock( page );

			// Every new post shares one browser backup, so a screen would
			// offer to restore the one before it: start each without it.
			await page.addInitScript( () => {
				Object.keys( window.sessionStorage )
					.filter( ( key ) =>
						key.startsWith( 'wp-autosave-block-editor-post-' )
					)
					.forEach( ( key ) =>
						window.sessionStorage.removeItem( key )
					);
			} );

			for ( const screen of EDITOR ) {
				await page.goto( screen.url );
				await page
					.locator( 'iframe[name="editor-canvas"]' )
					.waitFor( { timeout: 120000 } )
					.catch( () => {} );

				if ( screen.chooser ) {
					await page
						.getByRole( 'dialog' )
						.first()
						.waitFor( { timeout: 60000 } )
						.catch( () => {} );

					// Each starter preview is a frame that draws its modal
					// in its own time: wait until every one in view has.
					await page
						.waitForFunction(
							() =>
								[
									...document.querySelectorAll(
										'.modal-kit-picker__preview:not(.modal-kit-picker__sketch)'
									),
								]
									.filter( ( preview ) => {
										const box =
											preview.getBoundingClientRect();
										return (
											box.bottom > 0 &&
											box.top < window.innerHeight
										);
									} )
									.every( ( preview ) => {
										const doc =
											preview.querySelector(
												'iframe'
											)?.contentDocument;

										// With the page behind it (its own
										// frame) loaded too.
										return (
											doc?.querySelector(
												'.modal-kit'
											) &&
											[
												...doc.querySelectorAll(
													'iframe'
												),
											].every(
												( inner ) =>
													inner.contentDocument
														?.readyState ===
														'complete' &&
													inner.contentDocument.body
														?.childElementCount
											)
										);
									} ),
							null,
							{ timeout: 180000, polling: 500 }
						)
						.catch( () => {} );
				}

				// The modal's content arrives in the canvas some seconds after
				// the canvas itself. (Free and Pro 1.0.2 crash on a link to a
				// template: wait for the editor's error notice instead.)
				if ( ! screen.chooser ) {
					await Promise.any( [
						page
							.frameLocator( 'iframe[name="editor-canvas"]' )
							.locator( '.modal-kit .rich-text' )
							.first()
							.waitFor( { timeout: 120000 } ),
						page
							.locator( '.editor-error-boundary' )
							.waitFor( { timeout: 120000 } ),
					] ).catch( () => {} );
				}

				await settle( page );
				await loadFonts( page );

				await shoot( page, viewport, screen.id, {
					fullPage: false,
					steady: true,
				} );
			}
		} );

		test( `front end (${ viewport })`, async ( { browser } ) => {
			// Visitors: no admin bar, nothing remembered.
			const context = await browser.newContext( {
				viewport: size,
				reducedMotion: 'reduce',
				locale: 'en-US',
				timezoneId: 'UTC',
				storageState: { cookies: [], origins: [] },
			} );
			const page = await context.newPage();
			await fixClock( page );

			for ( const modal of FIXTURE.modals ) {
				if (
					( modal.status || 'publish' ) !== 'publish' ||
					false === modal.enabled
				) {
					continue;
				}

				await page.goto(
					`/visual-${ modal.slug }/?modal=${ modal.slug }`
				);
				await page
					.locator( `dialog.modal-kit[open], .modal-kit.is-inline` )
					.first()
					.waitFor( { timeout: 15000 } )
					.catch( () => {} );

				await shoot( page, viewport, `front-${ modal.slug }`, {
					fullPage: false,
				} );
			}

			await context.close();
		} );
	} );
}

test.afterAll( () => {
	const listFile = path.join( OUT, 'missing.json' );
	let list = missing;

	// A run of some screens (--grep) keeps what the full run found missing
	// for the screens it didn't retake.
	if ( process.env.VISUAL_PARTIAL && fs.existsSync( listFile ) ) {
		const ran = [ ...taken, ...missing ];
		list = [
			...JSON.parse( fs.readFileSync( listFile, 'utf8' ) ).filter(
				( entry ) => ! ran.includes( entry )
			),
			...missing,
		];
	}

	fs.mkdirSync( OUT, { recursive: true } );
	fs.writeFileSync( listFile, JSON.stringify( list, null, '\t' ) );
} );
