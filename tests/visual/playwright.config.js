/**
 * Screenshots of every screen on the visual fixture site. Started by
 * `npm run shots` (bin/visual.mjs), which sets WP_BASE_URL, VISUAL_SETUP and
 * VISUAL_OUT.
 */
const path = require( 'path' );
const { defineConfig, devices } = require( '@playwright/test' );

const out =
	process.env.VISUAL_OUT || path.join( __dirname, '../../artifacts/shots' );

module.exports = defineConfig( {
	testDir: __dirname,
	testMatch: 'screens.js',
	// PHP's built-in server answers one request at a time.
	workers: 1,
	fullyParallel: false,
	retries: 0,
	timeout: 15 * 60 * 1000,
	reporter: [ [ 'list' ] ],
	outputDir: path.join( out, '.results' ),
	globalSetup: require.resolve( './login.js' ),
	use: {
		...devices[ 'Desktop Chrome' ],
		baseURL: process.env.WP_BASE_URL || 'http://localhost:8096',
		storageState: path.join( out, '.auth.json' ),
		reducedMotion: 'reduce',
		locale: 'en-US',
		timezoneId: 'UTC',
		actionTimeout: 30 * 1000,
		navigationTimeout: 120 * 1000,
	},
} );
