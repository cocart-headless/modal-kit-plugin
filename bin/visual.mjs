/**
 * Before and after screenshots, and the inventory of what each release has,
 * on a fixture site of their own (not the dev or test site).
 *
 *   node bin/visual.mjs site                      Create the fixture site (once).
 *   node bin/visual.mjs setup <set-up>            Put a set-up's plugins in place, reset the site and seed it.
 *   node bin/visual.mjs shots --label=<label> [--ref=v1.0.2] [--setups=a,b] [--grep=text]
 *                                                 Screenshot every screen in each set-up (with --grep, only
 *                                                 the matching tests; the label's other screenshots stay).
 *   node bin/visual.mjs compare <label> [--against=<label>]
 *                                                 Compare a label with the one before it and with "before"; writes a report.
 *   node bin/visual.mjs inventory [--ref=v1.0.2] [--out=file]
 *                                                 Write the inventory of both plugins (tests/parity/inventory.php).
 *   node bin/visual.mjs parity                    Check that nothing in tests/parity/1.0.2.json is missing or changed.
 *   node bin/visual.mjs upgrade [--to=both-110]   Update a 1.0.2 copy of the fixture in place and check nothing it stored changed.
 *   node bin/visual.mjs wp <args>                 WP-CLI on the fixture site.
 *
 * With --free-from=<folder>, set-ups that use this repo's Free use a copy of
 * it in that folder instead, so the working copy can change while they run.
 *
 * Set-ups (Free / Pro): `free-110` (this repo alone), `both-110` (this repo and
 * ../modal-kit-pro), `pro102-free110`, `pro110-free102`. With --ref=v1.0.2
 * the set-ups are `free` (Free 1.0.2 alone) and `pro` (Free and Pro 1.0.2),
 * unzipped from the signed release zips in each repo's releases/ folder.
 *
 * Paths come from .env: VISUAL_PATH (C:/laragon/www/modal-kit-visual),
 * VISUAL_URL (http://localhost:8096), SHOTS_PATH (C:/laragon/mk-visual/shots).
 */
import {
	cpSync,
	existsSync,
	lstatSync,
	mkdirSync,
	openSync,
	readFileSync,
	readdirSync,
	rmSync,
	symlinkSync,
	writeFileSync,
	copyFileSync,
} from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { ROOT, loadEnv, run } from './lib.mjs';

/* eslint-disable no-console */

loadEnv();

const {
	LARAGON_PATH = 'C:/laragon',
	PHP_BINARY = 'php',
	WP_DEV_PATH = 'C:/laragon/www/modal-kit',
	VISUAL_PATH = 'C:/laragon/www/modal-kit-visual',
	VISUAL_URL = 'http://localhost:8096',
	SHOTS_PATH = 'C:/laragon/mk-visual/shots',
	RELEASES_PATH = 'C:/laragon/mk-visual/releases',
} = process.env;

const WP_CLI = join( LARAGON_PATH, 'bin/wp-cli/wp-cli.phar' );
const DB_NAME = 'modal_kit_visual';
const PRO_ROOT = resolve( ROOT, '../modal-kit-pro' );
const PORT = new URL( VISUAL_URL ).port || '80';

/**
 * Each set-up: which Free and Pro to install ('repo', a release version, or
 * null), and which "before" set-up it is compared with.
 */
const SETUPS = {
	free: { free: '1.0.2', pro: null, ref: true },
	pro: { free: '1.0.2', pro: '1.0.2', ref: true },
	'free-110': { free: 'repo', pro: null, before: 'free' },
	'both-110': { free: 'repo', pro: 'repo', before: 'pro' },
	'pro102-free110': { free: 'repo', pro: '1.0.2', before: 'pro' },
	'pro110-free102': { free: '1.0.2', pro: 'repo', before: 'pro' },
};

const args = process.argv.slice( 2 );
const command = args[ 0 ] || 'help';
const option = ( name, fallback = '' ) => {
	const found = args.find( ( arg ) => arg.startsWith( `--${ name }=` ) );
	return found ? found.slice( name.length + 3 ) : fallback;
};
const FREE_ROOT = option( 'free-from' )
	? resolve( option( 'free-from' ) )
	: ROOT;

const wp = ( wpArgs, options = {} ) =>
	run(
		PHP_BINARY,
		[
			WP_CLI,
			`--path=${ VISUAL_PATH }`,
			`--url=${ VISUAL_URL }`,
			...wpArgs,
		],
		options
	);

const wpOut = ( wpArgs ) =>
	spawnSync(
		PHP_BINARY,
		[
			WP_CLI,
			`--path=${ VISUAL_PATH }`,
			`--url=${ VISUAL_URL }`,
			...wpArgs,
		],
		{ encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }
	);

function isLink( path ) {
	try {
		return lstatSync( path ).isSymbolicLink();
	} catch {
		return false;
	}
}

function mysql( sql ) {
	const folder = readdirSync( join( LARAGON_PATH, 'bin/mysql' ) ).find(
		( name ) => name.startsWith( 'mysql' )
	);

	return run( join( LARAGON_PATH, 'bin/mysql', folder, 'bin/mysql.exe' ), [
		'-uroot',
		'-e',
		sql,
	] );
}

/**
 * Creates the site: WordPress copied from the dev site (same version), its
 * own database and config, Twenty Twenty-Five, WooCommerce linked from the
 * dev site, and the fixture's mu-plugin.
 */
function site() {
	if ( ! existsSync( join( VISUAL_PATH, 'wp-load.php' ) ) ) {
		cpSync( WP_DEV_PATH, VISUAL_PATH, {
			recursive: true,
			filter: ( path ) =>
				! /[\\/](wp-content|wp-config\.php|\.htaccess)$/.test( path ),
		} );
		console.log( `  copied WordPress into ${ VISUAL_PATH }` );
	}

	for ( const folder of [ 'plugins', 'themes', 'mu-plugins', 'uploads' ] ) {
		mkdirSync( join( VISUAL_PATH, 'wp-content', folder ), {
			recursive: true,
		} );
	}

	const theme = join( VISUAL_PATH, 'wp-content/themes/twentytwentyfive' );
	if ( ! existsSync( theme ) ) {
		cpSync(
			join( WP_DEV_PATH, 'wp-content/themes/twentytwentyfive' ),
			theme,
			{ recursive: true }
		);
	}

	const woo = join( VISUAL_PATH, 'wp-content/plugins/woocommerce' );
	if ( ! existsSync( woo ) ) {
		symlinkSync(
			join( WP_DEV_PATH, 'wp-content/plugins/woocommerce' ),
			woo,
			'junction'
		);
	}

	mysql(
		`CREATE DATABASE IF NOT EXISTS ${ DB_NAME } CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`
	);

	if ( ! existsSync( join( VISUAL_PATH, 'wp-config.php' ) ) ) {
		wp( [
			'config',
			'create',
			`--dbname=${ DB_NAME }`,
			'--dbuser=root',
			'--dbpass=',
			'--dbhost=localhost',
			'--skip-check',
		] );
		wp( [ 'config', 'set', 'WP_DEBUG', 'true', '--raw' ] );
		wp( [ 'config', 'set', 'WP_DEBUG_DISPLAY', 'false', '--raw' ] );
		wp( [ 'config', 'set', 'WP_DEBUG_LOG', 'true', '--raw' ] );
		wp( [ 'config', 'set', 'WP_ENVIRONMENT_TYPE', 'local' ] );
	}

	copyMuPlugin();
}

function copyMuPlugin() {
	copyFileSync(
		join( ROOT, 'tests/visual/mu-plugin.php' ),
		join( VISUAL_PATH, 'wp-content/mu-plugins/modal-kit-visual.php' )
	);
}

/**
 * The folder holding a release of a plugin, unzipped from the repo's
 * releases/ folder the first time it's needed.
 *
 * @param {string} slug    modal-kit or modal-kit-pro.
 * @param {string} version Version.
 * @return {string} Plugin folder.
 */
function release( slug, version ) {
	const folder = join( RELEASES_PATH, version );
	const plugin = join( folder, slug );

	if ( ! existsSync( join( plugin, `${ slug }.php` ) ) ) {
		const repo = 'modal-kit' === slug ? ROOT : PRO_ROOT;
		const zip = join( repo, 'releases', `${ slug }-${ version }.zip` );

		if ( ! existsSync( zip ) ) {
			throw new Error( `No release zip at ${ zip }.` );
		}

		mkdirSync( folder, { recursive: true } );
		// Windows' own tar reads zips; Git's doesn't.
		const tar = existsSync( 'C:/Windows/System32/tar.exe' )
			? 'C:/Windows/System32/tar.exe'
			: 'tar';
		if ( 0 !== run( tar, [ '-xf', zip, '-C', folder ] ) ) {
			throw new Error( `Could not unzip ${ zip }.` );
		}
	}

	return plugin;
}

/**
 * Where a set-up's copy of a plugin lives.
 *
 * @param {string}           slug    modal-kit or modal-kit-pro.
 * @param {string|undefined} version A release, 'repo' for the working copy, or nothing.
 * @return {string|null} Plugin folder, or null when the set-up leaves it out.
 */
function pluginSource( slug, version ) {
	if ( ! version ) {
		return null;
	}

	if ( 'repo' === version ) {
		return 'modal-kit' === slug ? FREE_ROOT : PRO_ROOT;
	}

	return release( slug, version );
}

function linkPlugin( slug, source ) {
	const linkPath = join( VISUAL_PATH, 'wp-content/plugins', slug );

	if ( isLink( linkPath ) ) {
		rmSync( linkPath, { force: true } );
	} else if ( existsSync( linkPath ) ) {
		throw new Error( `${ linkPath } is not a link. Remove it first.` );
	}

	if ( source ) {
		symlinkSync( source, linkPath, 'junction' );
	}
}

/**
 * Puts a set-up's plugins in place, resets the database, installs
 * WordPress, activates the plugins and seeds the fixture.
 *
 * @param {string} name Set-up.
 */
function setup( name ) {
	const config = SETUPS[ name ];

	if ( ! config ) {
		throw new Error( `Unknown set-up ${ name }.` );
	}

	linkPlugin( 'modal-kit', pluginSource( 'modal-kit', config.free ) );
	linkPlugin( 'modal-kit-pro', pluginSource( 'modal-kit-pro', config.pro ) );
	copyMuPlugin();

	if (
		0 !==
		mysql(
			`DROP DATABASE IF EXISTS ${ DB_NAME }; CREATE DATABASE ${ DB_NAME } CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`
		)
	) {
		throw new Error( 'Could not reset the database.' );
	}

	const steps = [
		[
			'core',
			'install',
			`--url=${ VISUAL_URL }`,
			'--title=Modal Kit Fixture',
			'--admin_user=admin',
			'--admin_password=password',
			'--admin_email=admin@example.test',
			'--skip-email',
		],
		[ 'theme', 'activate', 'twentytwentyfive', '--quiet' ],
		[ 'plugin', 'activate', 'woocommerce', '--quiet' ],
		[ 'plugin', 'activate', 'modal-kit', '--quiet' ],
		...( config.pro
			? [ [ 'plugin', 'activate', 'modal-kit-pro', '--quiet' ] ]
			: [] ),
		[ 'eval-file', join( ROOT, 'tests/visual/seed.php' ) ],
		[ 'rewrite', 'flush', '--quiet' ],
	];

	for ( const step of steps ) {
		if ( 0 !== wp( step ) ) {
			throw new Error( `wp ${ step.join( ' ' ) } failed.` );
		}
	}

	writeFileSync(
		join( VISUAL_PATH, 'wp-content/visual-setup.json' ),
		JSON.stringify( { setup: name, ...config }, null, '\t' )
	);
	console.log( `  ${ name } is ready at ${ VISUAL_URL }` );
}

// Servers started by serve(), stopped when this process ends.
const running = new Set();
let listening = false;

/**
 * Starts PHP's built-in server for the fixture site.
 *
 * @return {import('node:child_process').ChildProcess} Server.
 */
function serve() {
	// What the server says goes to server.log, for when it stops answering.
	mkdirSync( SHOTS_PATH, { recursive: true } );
	const log = openSync( join( SHOTS_PATH, 'server.log' ), 'a' );
	const server = spawn(
		PHP_BINARY,
		[
			'-S',
			`localhost:${ PORT }`,
			'-t',
			VISUAL_PATH,
			join( ROOT, 'bin/php-server-router.php' ),
		],
		{
			env: { ...process.env, WP_TESTS_PATH: VISUAL_PATH },
			stdio: [ 'ignore', log, log ],
		}
	);
	server.on( 'exit', ( code, signal ) =>
		writeFileSync(
			join( SHOTS_PATH, 'server.log' ),
			`${ new Date().toISOString() } server stopped (${ code ?? signal })
`,
			{ flag: 'a' }
		)
	);

	// Never leave a server running after this process.
	running.add( server );
	server.on( 'exit', () => running.delete( server ) );

	if ( ! listening ) {
		listening = true;
		process.on( 'exit', () => running.forEach( ( item ) => item.kill() ) );
		for ( const signal of [ 'SIGINT', 'SIGTERM' ] ) {
			process.on( signal, () => process.exit( 130 ) );
		}
	}

	return server;
}

/**
 * Stops a server started by serve(), and waits until it has.
 *
 * @param {import('node:child_process').ChildProcess|null} server Server.
 * @return {Promise<void>} Settles once it has stopped.
 */
function stop( server ) {
	if ( ! server || null !== server.exitCode || null !== server.signalCode ) {
		return Promise.resolve();
	}

	return new Promise( ( done ) => {
		server.once( 'exit', () => done() );
		server.kill();
	} );
}

async function waitFor( url, tries = 60 ) {
	for ( let i = 0; i < tries; i++ ) {
		try {
			const response = await fetch( url, { redirect: 'manual' } );
			if ( response.status < 500 ) {
				return true;
			}
		} catch {}
		await new Promise( ( done ) => setTimeout( done, 500 ) );
	}

	return false;
}

/**
 * Runs Playwright's screens spec against the running fixture site.
 *
 * @param {string} name  Set-up.
 * @param {string} label Label.
 * @return {Promise<number>} Exit code.
 */
function playwright( name, label ) {
	return new Promise( ( done ) => {
		const child = spawn(
			process.execPath,
			[
				join( ROOT, 'node_modules/@playwright/test/cli.js' ),
				'test',
				'--config',
				join( ROOT, 'tests/visual/playwright.config.js' ),
				...( option( 'grep' ) ? [ '--grep', option( 'grep' ) ] : [] ),
			],
			{
				cwd: ROOT,
				stdio: 'inherit',
				env: {
					...process.env,
					WP_BASE_URL: VISUAL_URL,
					VISUAL_SETUP: name,
					VISUAL_OUT: join( SHOTS_PATH, label, name ),
					VISUAL_PARTIAL: option( 'grep' ) ? '1' : '',
					VISUAL_PATH,
				},
			}
		);
		child.on( 'exit', ( code ) => done( code ?? 1 ) );
	} );
}

async function shots() {
	const label = option( 'label' );
	const ref = option( 'ref' );

	if ( ! label ) {
		throw new Error( 'Give a --label.' );
	}

	if ( ref && 'v1.0.2' !== ref ) {
		throw new Error( 'Only --ref=v1.0.2 is kept as a release zip.' );
	}

	const names = option( 'setups' )
		? option( 'setups' ).split( ',' )
		: Object.keys( SETUPS ).filter(
				( name ) => !! SETUPS[ name ].ref === !! ref
			);

	let server = null;
	let failed = 0;

	try {
		for ( const name of names ) {
			console.log( `\n${ name }: setting up` );
			// A new server for each set-up: they swap the plugin folders
			// under the same paths, and a running server's path cache would
			// keep loading the previous set-up's files for up to two minutes.
			await stop( server );
			setup( name );
			server = serve();

			if ( ! ( await waitFor( `${ VISUAL_URL }/wp-login.php` ) ) ) {
				throw new Error( `${ VISUAL_URL } isn't answering.` );
			}

			// A run of some screens (--grep) replaces only those.
			if ( ! option( 'grep' ) ) {
				rmSync( join( SHOTS_PATH, label, name ), {
					recursive: true,
					force: true,
				} );
			}
			const code = await playwright( name, label );
			failed += code ? 1 : 0;
		}
	} finally {
		await stop( server );
	}

	writeFileSync(
		join( SHOTS_PATH, label, 'label.json' ),
		JSON.stringify(
			{
				label,
				ref: ref || null,
				freeFrom: option( 'free-from' ) || null,
				setups: names,
				taken: new Date(),
			},
			null,
			'\t'
		)
	);
	console.log( `\nShots in ${ join( SHOTS_PATH, label ) }` );

	return failed ? 1 : 0;
}

async function inventory() {
	const ref = option( 'ref' );
	const name = ref ? 'pro' : 'both-110';
	const out =
		option( 'out' ) ||
		join( SHOTS_PATH, '..', `inventory-${ ref || 'current' }.json` );

	setup( name );

	const result = wpOut( [
		"--exec=define( 'WP_ADMIN', true );",
		'eval-file',
		join( ROOT, 'tests/parity/inventory.php' ),
	] );

	if ( 0 !== result.status ) {
		console.error( result.stderr );
		throw new Error( 'The inventory failed.' );
	}

	mkdirSync( dirname( out ), { recursive: true } );
	writeFileSync( out, result.stdout );
	console.log( `  inventory in ${ out }` );

	return out;
}

/**
 * Upgrade check: a 1.0.2 copy of the fixture is updated to a set-up's code
 * in place, and must keep every option, modal and modal meta as it was. New
 * options and the Modal Kit capabilities on roles are listed as added.
 *
 * @param {string} target Set-up to update to.
 * @return {number} Exit code.
 */
function upgradeCheck( target ) {
	const config = SETUPS[ target ];
	const dump = () => {
		const result = wpOut( [
			'eval-file',
			join( ROOT, 'tests/parity/dump.php' ),
		] );
		if ( 0 !== result.status ) {
			throw new Error( result.stderr );
		}
		return JSON.parse(
			result.stdout.slice( result.stdout.indexOf( '{' ) )
		);
	};
	const adminInit = () =>
		wp( [
			"--exec=define( 'WP_ADMIN', true );",
			'eval',
			"wp_set_current_user( 1 ); do_action( 'admin_init' );",
		] );

	setup( 'pro' );
	// Let one-time admin work (WooCommerce's) happen before the snapshot.
	adminInit();
	adminInit();
	const before = dump();

	linkPlugin( 'modal-kit', pluginSource( 'modal-kit', config.free ) );
	linkPlugin( 'modal-kit-pro', pluginSource( 'modal-kit-pro', config.pro ) );
	adminInit();
	const after = dump();

	// Options that change on their own between two requests.
	const VOLATILE =
		/^(_site_transient_|_transient_|cron$|rewrite_rules$|recently_activated$|action_scheduler|woocommerce_admin_|wc_|_wc_|jetpack_)/;
	const problems = [];
	const added = [];

	for ( const [ name, value ] of Object.entries( before.options ) ) {
		if ( VOLATILE.test( name ) || name === 'wp_user_roles' ) {
			continue;
		}
		if ( ! ( name in after.options ) ) {
			problems.push( `option ${ name } is gone` );
		} else if ( after.options[ name ] !== value ) {
			problems.push( `option ${ name } changed` );
		}
	}

	for ( const name of Object.keys( after.options ) ) {
		if ( ! ( name in before.options ) && ! VOLATILE.test( name ) ) {
			added.push( `option ${ name }` );
		}
	}

	for ( const part of [ 'posts', 'meta' ] ) {
		if (
			JSON.stringify( before[ part ] ) !== JSON.stringify( after[ part ] )
		) {
			problems.push( `modal ${ part } changed` );
		}
	}

	for ( const [ role, caps ] of Object.entries( before.roles ) ) {
		const now = after.roles[ role ] || [];
		for ( const cap of caps ) {
			if ( ! now.includes( cap ) ) {
				problems.push( `role ${ role } lost ${ cap }` );
			}
		}
		for ( const cap of now ) {
			if ( ! caps.includes( cap ) ) {
				( cap.startsWith( 'mk_' ) ? added : problems ).push(
					`role ${ role } gained ${ cap }`
				);
			}
		}
	}

	console.log( `\nAdded by the upgrade (${ added.length }):` );
	added.forEach( ( item ) => console.log( `  + ${ item }` ) );

	if ( problems.length ) {
		console.log( `\nChanged by the upgrade (${ problems.length }):` );
		problems.forEach( ( item ) => console.log( `  - ${ item }` ) );
		return 1;
	}

	console.log( '\nEvery 1.0.2 option, modal and modal meta is as it was.' );
	return 0;
}

async function main() {
	switch ( command ) {
		case 'site':
			site();
			console.log( `  the fixture site is in ${ VISUAL_PATH }` );
			return 0;

		case 'setup':
			setup( args[ 1 ] );
			return 0;

		case 'serve': {
			const server = serve();
			console.log( `  serving ${ VISUAL_URL } (Ctrl+C to stop)` );
			await new Promise( ( done ) => server.on( 'exit', done ) );
			return 0;
		}

		case 'shots':
			return shots();

		case 'compare': {
			const { compare } = await import( '../tests/visual/compare.mjs' );
			return compare( {
				shots: SHOTS_PATH,
				label: args[ 1 ],
				against: option( 'against' ),
				setups: SETUPS,
				root: ROOT,
			} );
		}

		case 'inventory':
			await inventory();
			return 0;

		case 'parity': {
			const current = await inventory();
			const { parity } = await import( '../tests/parity/compare.mjs' );
			return parity(
				JSON.parse(
					readFileSync(
						join( ROOT, 'tests/parity/1.0.2.json' ),
						'utf8'
					)
				),
				JSON.parse( readFileSync( current, 'utf8' ) )
			);
		}

		case 'upgrade':
			return upgradeCheck( option( 'to', 'both-110' ) );

		case 'wp':
			return wp( args.slice( 1 ) );

		default:
			console.log(
				readFileSync( new URL( import.meta.url ), 'utf8' )
					.split( '*/' )[ 0 ]
					.replace( /^\/\*\*|^ \* ?/gm, '' )
			);
			return 0;
	}
}

process.exitCode = await main().catch( ( error ) => {
	console.error( error.message );
	return 1;
} );
