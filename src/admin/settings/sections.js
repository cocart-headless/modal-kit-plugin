/**
 * The sections of the Settings page, in order, and what search finds in
 * each one.
 */
import { __ } from '@wordpress/i18n';
import { applyFilters } from '@wordpress/hooks';

import General from './general';
import Dashboard from './dashboard';
import Display from './display';
import Accessibility from './accessibility';
import Access from './access';
import Tools from './tools';
import Styles from './styles';
import Updates from './updates';
import Pro from './pro';
import { isAdmin } from './components';
import { usableSections, withLegacyTabs, withoutAdminOnly } from './model';

/**
 * A search entry: the row it goes to and the words that find it.
 *
 * @param {string} anchor   Row anchor (its id).
 * @param {string} label    Row label, as shown.
 * @param {string} keywords Other words people may type.
 * @return {Object} { anchor, label, keywords }.
 */
const entry = ( anchor, label, keywords ) => ( { anchor, label, keywords } );

/**
 * Modal Kit's own sections.
 *
 * Each section: name (the URL hash), title, hint (under the title in the
 * section list), Component (receives { notify }), and optionally:
 * - saves: false when nothing in it goes through the save bar;
 * - isNew: shows "New" in the section list;
 * - options: the option names it edits, so the save bar can say where the
 *   unsaved changes are (default: modal_kit_{name});
 * - search: [ { anchor, label, keywords } ].
 *
 * @return {Object[]} Sections.
 */
function ownSections() {
	const sections = [
		{
			name: 'general',
			title: __( 'General', 'modal-kit' ),
			hint: __(
				'How often modals open, links, who is left out',
				'modal-kit'
			),
			Component: General,
			search: [
				entry(
					'modal-kit-row-limit',
					__( 'Auto-open limit', 'modal-kit' ),
					__( 'frequency how many per page popups', 'modal-kit' )
				),
				entry(
					'modal-kit-row-cooldown',
					__( 'Time between modals', 'modal-kit' ),
					__( 'cool-down cooldown seconds delay', 'modal-kit' )
				),
				entry(
					'modal-kit-row-remember',
					__( 'Remember closed modals', 'modal-kit' ),
					__( 'dismissals seen localStorage cookies', 'modal-kit' )
				),
				entry(
					'modal-kit-row-roles',
					__( 'Who doesn’t see modals', 'modal-kit' ),
					__( 'roles exclude hide logged-in users', 'modal-kit' )
				),
				entry(
					'modal-kit-row-links',
					__( 'Modal links', 'modal-kit' ),
					__( 'anchor hash query url address', 'modal-kit' )
				),
				entry(
					'modal-kit-row-prefix',
					__( 'Link prefix', 'modal-kit' ),
					__( 'anchor slug clash', 'modal-kit' )
				),
			],
		},
		{
			name: 'dashboard',
			title: __( 'Dashboard', 'modal-kit' ),
			hint: __(
				'Usage counts, problem checks, widget, guides',
				'modal-kit'
			),
			Component: Dashboard,
			isNew: true,
			options: [
				'modal_kit_usage',
				'modal_kit_health_settings',
				'modal_kit_dashboard_settings',
			],
			search: [
				entry(
					'modal-kit-row-usage-count',
					__( 'Count how modals are used', 'modal-kit' ),
					__(
						'usage stats statistics tracking views clicks privacy beacon',
						'modal-kit'
					)
				),
				entry(
					'modal-kit-row-usage-months',
					__( 'Keep counts for', 'modal-kit' ),
					__( 'retention months delete', 'modal-kit' )
				),
				entry(
					'modal-kit-row-usage-privacy',
					__( 'Privacy policy text', 'modal-kit' ),
					__( 'gdpr policy suggested text', 'modal-kit' )
				),
				entry(
					'modal-kit-row-health-hourly',
					__( 'Check every hour', 'modal-kit' ),
					__(
						'problem checks needs a look health cron schedule',
						'modal-kit'
					)
				),
				entry(
					'modal-kit-row-health-checks',
					__( 'Problem checks', 'modal-kit' ),
					__(
						'needs a look broken links overlapping trigger never fires theme buttons',
						'modal-kit'
					)
				),
				entry(
					'modal-kit-row-milestones',
					__( 'Celebrate milestones', 'modal-kit' ),
					__( 'first modal live views notice', 'modal-kit' )
				),
				entry(
					'modal-kit-row-guides',
					__( 'Show short guides the first time', 'modal-kit' ),
					__( 'welcome tour onboarding help', 'modal-kit' )
				),
				entry(
					'modal-kit-row-guides-reset',
					__( 'Show my guides again', 'modal-kit' ),
					__( 'reset dashboard panels layout tour', 'modal-kit' )
				),
				entry(
					'modal-kit-row-widget',
					__( 'WordPress Dashboard widget', 'modal-kit' ),
					__(
						'wp-admin home screen options at a glance',
						'modal-kit'
					)
				),
			],
		},
		{
			name: 'display',
			title: __( 'Display', 'modal-kit' ),
			hint: __(
				'Defaults for new modals, with a live preview',
				'modal-kit'
			),
			Component: Display,
			search: [
				entry(
					'modal-kit-row-layout',
					__( 'Layout', 'modal-kit' ),
					__(
						'default centered corner bar drawer sheet split full-screen inline position',
						'modal-kit'
					)
				),
				entry(
					'modal-kit-row-mobile',
					__( 'On phones', 'modal-kit' ),
					__( 'mobile responsive sheet', 'modal-kit' )
				),
				entry(
					'modal-kit-row-size',
					__( 'Size', 'modal-kit' ),
					__( 'width small medium large wide', 'modal-kit' )
				),
				entry(
					'modal-kit-row-style',
					__( 'Style', 'modal-kit' ),
					__( 'look accent color fonts', 'modal-kit' )
				),
				entry(
					'modal-kit-row-overlay',
					__( 'Overlay', 'modal-kit' ),
					__( 'backdrop dim color opacity', 'modal-kit' )
				),
				entry(
					'modal-kit-row-close',
					__( 'Close button', 'modal-kit' ),
					__( 'x label visible', 'modal-kit' )
				),
				entry(
					'modal-kit-row-animation',
					__( 'Animation', 'modal-kit' ),
					__( 'fade rise motion', 'modal-kit' )
				),
				entry(
					'modal-kit-row-breakpoint',
					__( 'Phone breakpoint', 'modal-kit' ),
					__( 'mobile width advanced', 'modal-kit' )
				),
				entry(
					'modal-kit-row-z',
					__( 'Stacking (z-index)', 'modal-kit' ),
					__( 'z-index sticky header on top advanced', 'modal-kit' )
				),
			],
		},
		{
			name: 'accessibility',
			title: __( 'Accessibility', 'modal-kit' ),
			hint: __( 'Names, focus, motion and timing', 'modal-kit' ),
			Component: Accessibility,
			search: [
				entry(
					'modal-kit-row-name',
					__( 'Accessible name', 'modal-kit' ),
					__( 'screen reader label aria', 'modal-kit' )
				),
				entry(
					'modal-kit-row-focus',
					__( 'Focus when opened', 'modal-kit' ),
					__( 'keyboard', 'modal-kit' )
				),
				entry(
					'modal-kit-row-close-label',
					__( 'Close button label', 'modal-kit' ),
					__( 'screen reader', 'modal-kit' )
				),
				entry(
					'modal-kit-row-behind',
					__( 'Page behind', 'modal-kit' ),
					__( 'scroll lock inert', 'modal-kit' )
				),
				entry(
					'modal-kit-row-motion',
					__( 'Reduced motion', 'modal-kit' ),
					__( 'animation vestibular', 'modal-kit' )
				),
				entry(
					'modal-kit-row-auto-close',
					__( 'Auto-close', 'modal-kit' ),
					__( 'timer pause wcag', 'modal-kit' )
				),
			],
		},
		{
			name: 'access',
			title: __( 'Access', 'modal-kit' ),
			hint: __( 'Which roles can edit, publish and pause', 'modal-kit' ),
			Component: Access,
			isNew: true,
			// Its boxes are roles, not options: the page counts them itself.
			options: [],
			search: [
				entry(
					'modal-kit-row-access',
					__( 'Who can do what', 'modal-kit' ),
					__(
						'roles permissions capabilities shop manager editor author publish',
						'modal-kit'
					)
				),
			],
		},
		{
			name: 'styles',
			title: __( 'Styles', 'modal-kit' ),
			hint: __( 'Colors, fonts and corners you can reuse', 'modal-kit' ),
			Component: Styles,
			saves: false,
			search: [
				entry(
					'modal-kit-styles',
					__( 'Styles', 'modal-kit' ),
					__( 'import export duplicate delete fonts', 'modal-kit' )
				),
			],
		},
		{
			name: 'tools',
			title: __( 'Tools', 'modal-kit' ),
			hint: __( 'Pause all, import, export and testing', 'modal-kit' ),
			Component: Tools,
			search: [
				entry(
					'modal-kit-row-pause-all',
					__( 'Pause all modals', 'modal-kit' ),
					__(
						'stop disable turn off resume maintenance',
						'modal-kit'
					)
				),
				entry(
					'modal-kit-row-export',
					__( 'Export', 'modal-kit' ),
					__( 'download json backup move', 'modal-kit' )
				),
				entry(
					'modal-kit-row-import',
					__( 'Import', 'modal-kit' ),
					__( 'upload json', 'modal-kit' )
				),
				entry(
					'modal-kit-row-seen',
					__( 'Already seen', 'modal-kit' ),
					__( 'reset testing frequency', 'modal-kit' )
				),
				entry(
					'modal-kit-row-debug',
					__( 'Debug mode', 'modal-kit' ),
					__( 'console log why', 'modal-kit' )
				),
				entry(
					'modal-kit-row-wizard',
					__( 'Setup wizard', 'modal-kit' ),
					__( 'run again onboarding', 'modal-kit' )
				),
				entry(
					'modal-kit-row-uninstall',
					__( 'When the plugin is deleted', 'modal-kit' ),
					__( 'uninstall delete data remove', 'modal-kit' )
				),
			],
		},
		{
			name: 'updates',
			title: __( 'Updates', 'modal-kit' ),
			hint: __( 'Version, channel and rollback', 'modal-kit' ),
			Component: Updates,
			saves: false,
			search: [
				entry(
					'modal-kit-row-auto-update',
					__( 'Automatic updates', 'modal-kit' ),
					__( 'auto update', 'modal-kit' )
				),
				entry(
					'modal-kit-row-channel',
					__( 'Release channel', 'modal-kit' ),
					__( 'beta stable', 'modal-kit' )
				),
				entry(
					'modal-kit-row-pause',
					__( 'Pause updates', 'modal-kit' ),
					__( 'hold resume', 'modal-kit' )
				),
				entry(
					'modal-kit-row-rollback',
					__( 'Roll back', 'modal-kit' ),
					__( 'downgrade earlier version', 'modal-kit' )
				),
			],
		},
		{
			name: 'pro',
			title: __( 'Pro', 'modal-kit' ),
			hint: __( 'What Pro adds, and Pro tips', 'modal-kit' ),
			Component: Pro,
			search: [
				entry(
					'modal-kit-row-pro-tips',
					__( 'Pro tips', 'modal-kit' ),
					__( 'hide badges upgrade', 'modal-kit' )
				),
			],
		},
	];

	return isAdmin() ? sections : withoutAdminOnly( sections );
}

/**
 * Every section, in order.
 *
 * Add-ons built for Modal Kit 1.0 add tabs through `modalKit.settingsTabs`
 * ({ name, title, Component, saves }); they become sections here, drawn in
 * a card. Add-ons built for 1.1 add sections through
 * `modalKit.settings.sections`, with every key listed in ownSections().
 *
 * @return {Object[]} Sections.
 */
export function getSections() {
	const own = ownSections();
	const sections = withLegacyTabs(
		own,
		applyFilters( 'modalKit.settingsTabs', own )
	);

	return usableSections(
		applyFilters( 'modalKit.settings.sections', sections ),
		sections
	);
}
