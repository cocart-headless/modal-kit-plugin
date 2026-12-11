/**
 * The panels. Each one: { id, title, defaultColumn (top, main or side),
 * render (a component given { context }), Actions (optional, in its
 * header), capability (optional, a key of the page data's `can`),
 * requiresPro, isAvailable( context ) }. An add-on adds its own through the
 * JS filter `modalKit.dashboard.panels`.
 */
import { __ } from '@wordpress/i18n';
import { applyFilters } from '@wordpress/hooks';

import ComingUpPanel from './coming-up';
import DevicesPanel from './devices';
import HealthPanel, { HealthActions } from './health';
import ModalsPanel, { countsLine } from './modals';
import ProNote, { listing } from './pro';
import SetupPanel from './setup';
import SummaryTiles from './summary';

/**
 * Free's panels, in their default order.
 *
 * @return {Object[]} Panels.
 */
function ownPanels() {
	return [
		{
			id: 'summary',
			title: __( 'Summary tiles', 'modal-kit' ),
			defaultColumn: 'top',
			render: SummaryTiles,
			bare: true,
		},
		{
			id: 'needs-look',
			title: __( 'Needs a look', 'modal-kit' ),
			defaultColumn: 'side',
			render: HealthPanel,
			Actions: HealthActions,
		},
		{
			id: 'modals',
			title: __( 'Your modals', 'modal-kit' ),
			defaultColumn: 'main',
			render: ModalsPanel,
			Actions: ( { context } ) => (
				<span className="modal-kit-panel__meta">
					{ countsLine( context.summary.data?.modals ) }
				</span>
			),
		},
		{
			id: 'coming-up',
			title: __( 'Coming up', 'modal-kit' ),
			defaultColumn: 'main',
			render: ComingUpPanel,
			Actions: () => (
				<span className="modal-kit-panel__meta">
					{ __( 'Next 30 days', 'modal-kit' ) }
				</span>
			),
		},
		{
			id: 'devices',
			title: __( 'Where they’re seen', 'modal-kit' ),
			defaultColumn: 'main',
			render: DevicesPanel,
		},
		{
			id: 'setup',
			title: __( 'Your setup', 'modal-kit' ),
			defaultColumn: 'side',
			render: SetupPanel,
			Actions: ( { context } ) =>
				context.data.can.settings ? (
					<a href={ context.data.urls.settings }>
						{ __( 'Settings', 'modal-kit' ) }
					</a>
				) : null,
		},
		{
			id: 'pro-note',
			title: __( 'Pro note', 'modal-kit' ),
			defaultColumn: 'side',
			render: ProNote,
			bare: true,
			isAvailable: ( context ) =>
				Boolean( listing( context, 'dashboard-note' ) ),
		},
	];
}

/**
 * Every panel this person can have, with add-ons'.
 *
 * @param {Object} context Dashboard context ({ data, isProActive }).
 * @return {Object[]} Panels.
 */
export function registeredPanels( context ) {
	const panels = applyFilters(
		'modalKit.dashboard.panels',
		ownPanels(),
		context
	);

	return ( Array.isArray( panels ) ? panels : ownPanels() ).filter(
		( panel ) =>
			panel?.id &&
			panel.render &&
			( ! panel.requiresPro || context.data.isProActive ) &&
			( ! panel.capability || context.data.can[ panel.capability ] )
	);
}

/**
 * Whether a registered panel has something to show right now.
 *
 * @param {Object} panel   Panel.
 * @param {Object} context Dashboard context.
 * @return {boolean} Available.
 */
export function isAvailable( panel, context ) {
	return ! panel.isAvailable || panel.isAvailable( context );
}
