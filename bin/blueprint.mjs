/**
 * Builds the Playground blueprints for the demo sites, which the package
 * server serves at /playground/modal-kit and /playground/modal-kit-pro. The
 * server installs the latest releases itself (Modal Kit, then Pro), right
 * after the blueprint's last installPlugin step, so the blueprints have no
 * install step for them.
 *
 * The demo content is bin/demos.php, the same script `npm run demos` runs on
 * the dev site: every starter on a page of its own that explains when it
 * opens, an "All at once" page and a welcome page, which becomes the front
 * page. bin/demo-site.php then tidies the site: no sample plugins or
 * content, and the logo, menu and footer for the demo. The pictures and
 * stylesheet in bin/demo-assets/ are written into the blueprint. Both demos
 * name their theme, so a new WordPress default doesn't restyle them. The Pro
 * demo adds WooCommerce, for the store starters.
 *
 *   npm run blueprint                write blueprints/modal-kit.json and
 *                                    blueprints/modal-kit-pro.json in the
 *                                    package server's checkout
 *                                    (PACKAGE_PROVIDER_PATH in .env)
 *   npm run blueprint -- --server=<folder>
 *                                    write them somewhere else
 *   npm run blueprint -- --local     also write a test bundle in
 *                                    artifacts/blueprint/ that installs the
 *                                    local zip (npm run plugin-zip first)
 *   npm run blueprint -- --local --pro
 *                                    the same for the Pro demo, with Pro's
 *                                    zip from ../modal-kit-pro/releases/
 *
 * Try the bundle with:
 *   `npx @wp-playground/cli server --blueprint=artifacts/blueprint/ --blueprint-may-read-adjacent-files`
 */
/* eslint-disable no-console */
import {
	copyFileSync,
	existsSync,
	mkdirSync,
	readFileSync,
	readdirSync,
	rmSync,
	writeFileSync,
} from 'fs';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';
import { releaseZip } from './lib.mjs';

const ROOT = join( dirname( fileURLToPath( import.meta.url ) ), '..' );
const LOCAL = join( ROOT, 'artifacts/blueprint' );
const ZIP = releaseZip( 'modal-kit' );
const PRO = join( ROOT, '../modal-kit-pro' );

if ( existsSync( join( ROOT, '.env' ) ) ) {
	process.loadEnvFile( join( ROOT, '.env' ) );
}

const read = ( file ) =>
	readFileSync( join( ROOT, file ), 'utf8' ).replace( /\r\n/g, '\n' );

// A PHP file run after WordPress has loaded, as the demo site.
const script = ( before, file, after = [] ) =>
	[
		'<?php',
		"require '/wordpress/wp-load.php';",
		"define( 'MODAL_KIT_DEMO_SITE', true );",
		...before,
		'?>',
		read( file ).trimEnd(),
		'',
		...after,
		'',
	].join( '\n' );

/**
 * Writes bin/demo-assets/ to the demo's uploads folder.
 *
 * @param {boolean} pro Whether it's the Pro demo.
 * @return {Object} Blueprint step.
 */
const assets = ( pro ) => {
	const folder = join( ROOT, 'bin/demo-assets' );
	const others = pro
		? [ 'logo.svg', 'download.js', 'download.webp' ]
		: [ 'logo-pro.svg' ];
	const files = readdirSync( folder ).filter(
		( file ) => ! others.includes( file )
	);

	return {
		step: 'runPHP',
		code: [
			'<?php',
			"require '/wordpress/wp-load.php';",
			"$folder = wp_upload_dir()['basedir'] . '/modal-kit-demo/';",
			'wp_mkdir_p( $folder );',
			...files.map(
				( file ) =>
					`file_put_contents( $folder . '${ file }', base64_decode( '${ readFileSync(
						join( folder, file )
					).toString( 'base64' ) }' ) );`
			),
			'',
		].join( '\n' ),
	};
};

/**
 * The free demo's look: Twenty Twenty-Five in Modal Kit's colors, saved as
 * the Site Editor saves them, so modals that follow the theme pick them up.
 */
const BRAND = {
	version: 3,
	isGlobalStylesUserThemeJSON: true,
	settings: {
		color: {
			palette: {
				theme: [
					[ 'base', 'Base', '#ffffff' ],
					[ 'contrast', 'Contrast', '#1c1a24' ],
					[ 'accent-1', 'Violet', '#5b3fd0' ],
					[ 'accent-2', 'Pale violet', '#e4ddfb' ],
					[ 'accent-3', 'Deep violet', '#46309f' ],
					[ 'accent-4', 'Gray', '#55536a' ],
					[ 'accent-5', 'Violet tint', '#f3f0fd' ],
					[
						'accent-6',
						'Line',
						'color-mix(in srgb, currentColor 20%, transparent)',
					],
				].map( ( [ slug, name, color ] ) => ( { slug, name, color } ) ),
			},
		},
	},
	styles: {
		typography: { fontWeight: '400' },
		elements: {
			button: {
				border: { radius: '10px' },
				color: {
					background: 'var:preset|color|accent-1',
					text: 'var:preset|color|base',
				},
				':hover': {
					color: {
						background: 'var:preset|color|accent-3',
						text: 'var:preset|color|base',
					},
				},
				typography: { fontWeight: '600' },
			},
			heading: { typography: { fontWeight: '600' } },
		},
	},
};

/**
 * The steps that build the demo content.
 *
 * @param {boolean} pro Whether it's the Pro demo.
 * @return {Object[]} Blueprint steps.
 */
const content = ( pro ) => [
	assets( pro ),
	...( pro
		? [
				{
					step: 'runPHP',
					code: [
						'<?php',
						"require '/wordpress/wp-load.php';",
						'// A store that is open, with its pages, and no setup wizard.',
						"// Activation asks for a redirect to WooCommerce's setup for 30 seconds:",
						'// the demo is often ready sooner, and the first admin page would go there.',
						"delete_transient( '_wc_activation_redirect' );",
						"update_option( 'woocommerce_coming_soon', 'no' );",
						"update_option( 'woocommerce_store_pages_only', 'no' );",
						"update_option( 'woocommerce_task_list_hidden', 'yes' );",
						"if ( class_exists( 'WC_Install' ) ) { WC_Install::create_pages(); }",
						'',
					].join( '\n' ),
				},
			]
		: [] ),
	{
		step: 'writeFile',
		path: '/wordpress/wp-content/mu-plugins/modal-kit-demos.php',
		data: read( 'bin/demos-mu-plugin.php' ),
	},
	{
		step: 'runPHP',
		code: script(
			[
				'// The demo opens on its pages, not the first-run setup.',
				"delete_transient( 'modal_kit_wizard_redirect' );",
				"update_option( 'modal_kit_wizard_done', time(), false );",
				'// Every modal opens every time, so visitors can go from demo to demo:',
				'// no auto-open limit, no cool-down, and nothing remembered.',
				'update_option(',
				"\t'modal_kit_general',",
				"\tarray_merge( (array) get_option( 'modal_kit_general', array() ), array( 'autoOpenLimit' => 0, 'cooldown' => 0, 'remember' => 'none' ) )",
				');',
			],
			'bin/demos.php',
			[
				`update_option( 'blogname', '${
					pro ? 'Modal Kit Pro demo' : 'Modal Kit demo'
				}' );`,
				"update_option( 'blogdescription', 'Modals made of blocks' );",
				// The Pro demo's theme has a store homepage of its own; the
				// welcome page is where visitors land instead.
				...( pro
					? []
					: [
							"update_option( 'show_on_front', 'page' );",
							"update_option( 'page_on_front', $index );",
						] ),
			]
		),
	},
	{ step: 'runPHP', code: script( [], 'bin/demo-site.php' ) },
];

/**
 * A demo's blueprint, installing the given plugin resources first, or with
 * no install step for Modal Kit's own plugins when there are none.
 *
 * @param {boolean}  pro     Whether it's the Pro demo.
 * @param {Object[]} plugins Plugin resources, in install order.
 * @return {Object} Blueprint.
 */
export function blueprint( pro, plugins = [] ) {
	const install = ( pluginData ) => ( {
		step: 'installPlugin',
		pluginData,
		options: { activate: true },
	} );

	return {
		$schema: 'https://playground.wordpress.net/blueprint-schema.json',
		meta: {
			title: pro ? 'Modal Kit Pro demo' : 'Modal Kit demo',
			author: 'CoCart Headless, LLC',
			description: pro
				? 'Every Modal Kit starter and Pro feature on a page of its own, opening on its real trigger, with a WooCommerce store for the store starters.'
				: 'Every free Modal Kit starter on a page of its own, opening on its real trigger, with an index of them all.',
		},
		landingPage: pro ? '/modal-kit-demos/' : '/',
		preferredVersions: { php: '8.3', wp: 'latest' },
		features: { networking: true },
		login: true,
		steps: [
			// No theme or plugin file editor in the demo.
			{
				step: 'defineWpConfigConsts',
				consts: { DISALLOW_FILE_EDIT: true },
			},
			...( pro
				? [
						install( {
							resource: 'wordpress.org/plugins',
							slug: 'woocommerce',
						} ),
					]
				: [] ),
			// Letters in place of the gray default avatars.
			install( {
				resource: 'wordpress.org/plugins',
				slug: 'leira-letter-avatar',
			} ),
			...plugins.map( install ),
			...( pro ? store() : brand() ),
			...content( pro ),
		],
	};
}

/**
 * The free demo's theme, in Modal Kit's colors. Before the demo content, so
 * its modals use them.
 *
 * @return {Object[]} Blueprint steps.
 */
function brand() {
	return [
		{
			step: 'installTheme',
			themeData: {
				resource: 'wordpress.org/themes',
				slug: 'twentytwentyfive',
			},
			options: { activate: true },
		},
		{
			step: 'runPHP',
			code: [
				'<?php',
				"require '/wordpress/wp-load.php';",
				'// As the admin: WordPress ties the styles to the theme only for',
				'// someone who may edit it.',
				'wp_set_current_user( 1 );',
				'wp_update_post( wp_slash( array(',
				"\t'ID'           => WP_Theme_JSON_Resolver::get_user_global_styles_post_id(),",
				`\t'post_content' => '${ JSON.stringify( BRAND ) }',`,
				') ) );',
				'',
			].join( '\n' ),
		},
	];
}

/**
 * The Pro demo's store: a US shop that takes test payments, in the Purple
 * theme. Before the demo content, so its pages and modals use Purple's
 * palette.
 *
 * @return {Object[]} Blueprint steps.
 */
function store() {
	return [
		{
			step: 'installTheme',
			themeData: { resource: 'wordpress.org/themes', slug: 'purple' },
			options: { activate: true },
		},
		{
			step: 'setSiteOptions',
			options: {
				blog_public: 0,
				woocommerce_store_city: 'Los Angeles',
				woocommerce_store_address: '123 Main St',
				woocommerce_store_postcode: '90038',
				woocommerce_default_country: 'US:CA',
				woocommerce_onboarding_profile: { skipped: true },
				woocommerce_currency: 'USD',
				woocommerce_weight_unit: 'lbs',
				woocommerce_dimension_unit: 'in',
				woocommerce_allow_tracking: 'no',
				woocommerce_enable_coupons: 'yes',
				woocommerce_calc_discounts_sequentially: 'no',
				woocommerce_ship_to_countries: 'specific',
				woocommerce_specific_ship_to_countries: [ 'US' ],
				woocommerce_cheque_settings: { enabled: 'yes' },
				woocommerce_bacs_settings: { enabled: 'yes' },
				woocommerce_cod_settings: { enabled: 'yes' },
				woocommerce_newly_installed: 'no',
				woocommerce_custom_orders_table_enabled: 'yes',
				woocommerce_show_marketplace_suggestions: 'no',
			},
		},
	];
}

const write = ( file, data ) => {
	mkdirSync( dirname( file ), { recursive: true } );
	writeFileSync( file, JSON.stringify( data, null, '\t' ) + '\n' );
	console.log( `Wrote ${ file }` );
};

const folder =
	process.argv
		.find( ( arg ) => arg.startsWith( '--server=' ) )
		?.slice( '--server='.length ) ??
	( process.env.PACKAGE_PROVIDER_PATH &&
		join( process.env.PACKAGE_PROVIDER_PATH, 'blueprints' ) );

if ( ! folder ) {
	console.error(
		'Set PACKAGE_PROVIDER_PATH in .env, or pass --server=<folder>.'
	);
	process.exit( 1 );
}

write( join( folder, 'modal-kit.json' ), blueprint( false ) );
write( join( folder, 'modal-kit-pro.json' ), blueprint( true ) );

if ( process.argv.includes( '--local' ) ) {
	const pro = process.argv.includes( '--pro' );
	const proZip =
		pro &&
		join(
			PRO,
			'releases',
			`modal-kit-pro-${
				JSON.parse(
					readFileSync( join( PRO, 'package.json' ), 'utf8' )
				).version
			}.zip`
		);

	for ( const zip of [ ZIP, proZip ].filter( Boolean ) ) {
		if ( ! existsSync( zip ) ) {
			console.error( `No ${ zip }: build its zip first.` );
			process.exit( 1 );
		}
	}

	rmSync( LOCAL, { recursive: true, force: true } );
	mkdirSync( LOCAL, { recursive: true } );
	copyFileSync( ZIP, join( LOCAL, 'modal-kit.zip' ) );

	const plugins = [ { resource: 'bundled', path: '/modal-kit.zip' } ];

	if ( pro ) {
		copyFileSync( proZip, join( LOCAL, 'modal-kit-pro.zip' ) );
		plugins.push( { resource: 'bundled', path: '/modal-kit-pro.zip' } );
	}

	write( join( LOCAL, 'blueprint.json' ), blueprint( pro, plugins ) );
}
