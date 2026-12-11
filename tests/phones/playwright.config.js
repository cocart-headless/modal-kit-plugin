/**
 * Phones: the admin flows at 390 × 844, with touch. The same specs as
 * `test:e2e`, so a flow that works on a desktop is shown to work on a phone.
 *
 *   npm run test:phones
 */
const { defineConfig, devices } = require( '@playwright/test' );
const baseConfig = require( '../../playwright.config' );

module.exports = defineConfig( {
	...baseConfig,
	testDir: '../e2e',
	testMatch: [
		'dashboard.spec.js',
		'pause.spec.js',
		'guides.spec.js',
		'access.spec.js',
		'settings.spec.js',
		'upsell.spec.js',
		'admin.spec.js',
		'styles.spec.js',
	],
	outputDir: '../../artifacts/phone-results',
	// The screenshot baselines are desktop ones.
	ignoreSnapshots: true,
	projects: [
		{
			name: 'phone',
			use: {
				...devices[ 'Desktop Chrome' ],
				viewport: { width: 390, height: 844 },
				isMobile: true,
				hasTouch: true,
			},
		},
	],
} );
