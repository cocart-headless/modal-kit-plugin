/**
 * Settings → Access without the interface: the columns, what ticking a box
 * does, and the line beside Save.
 */
import { __, sprintf } from '@wordpress/i18n';

export const CAPS = {
	view: 'mk_view_dashboard',
	edit: 'mk_edit_modals',
	publish: 'mk_publish_modals',
	pause: 'mk_pause_all',
	settings: 'mk_manage_settings',
};

/**
 * The columns, in order.
 *
 * @return {{ cap: string, label: string }[]} Columns.
 */
export function columns() {
	return [
		{ cap: CAPS.view, label: __( 'See Dashboard & results', 'modal-kit' ) },
		{ cap: CAPS.edit, label: __( 'Create & edit modals', 'modal-kit' ) },
		{ cap: CAPS.publish, label: __( 'Publish modals', 'modal-kit' ) },
		{ cap: CAPS.pause, label: __( 'Pause all', 'modal-kit' ) },
		{ cap: CAPS.settings, label: __( 'Change settings', 'modal-kit' ) },
	];
}

/**
 * A role's capabilities after ticking or unticking one: publishing needs
 * editing, so each brings or takes the other with it.
 *
 * @param {Object<string, boolean>} caps    Capability => has it.
 * @param {string}                  cap     The one changed.
 * @param {boolean}                 checked Ticked.
 * @return {Object<string, boolean>} New capabilities.
 */
export function toggle( caps, cap, checked ) {
	const next = { ...caps, [ cap ]: checked };

	if ( cap === CAPS.publish && checked ) {
		next[ CAPS.edit ] = true;
	}

	if ( cap === CAPS.edit && ! checked ) {
		next[ CAPS.publish ] = false;
	}

	return next;
}

/**
 * Joins role names into a list in the page's language ("Editor and Author").
 *
 * @param {string[]} names Role names.
 * @return {string} List.
 */
export function list( names ) {
	try {
		return new Intl.ListFormat(
			globalThis.document?.documentElement.lang || undefined,
			{ type: 'conjunction' }
		).format( names );
	} catch {
		return names.join( ', ' );
	}
}

/**
 * The line beside Save: who drafts and who publishes.
 *
 * @param {Object[]} roles Rows.
 * @return {string} Summary, or '' when nobody only drafts.
 */
export function summary( roles ) {
	const drafts = roles
		.filter(
			( role ) => role.caps[ CAPS.edit ] && ! role.caps[ CAPS.publish ]
		)
		.map( ( role ) => role.label );

	if ( ! drafts.length ) {
		return '';
	}

	const publishes = roles
		.filter( ( role ) => role.caps[ CAPS.publish ] )
		.map( ( role ) => role.label );

	return sprintf(
		/* translators: 1: roles that can only draft, 2: roles that can publish. */
		__( 'Can draft modals: %1$s. Can publish them: %2$s.', 'modal-kit' ),
		list( drafts ),
		list( publishes )
	);
}

/**
 * How many boxes differ from what's saved.
 *
 * @param {Object[]} saved Rows as saved.
 * @param {Object[]} roles Rows as edited.
 * @return {number} Changed boxes.
 */
export function countAccessChanges( saved, roles ) {
	const before = Object.fromEntries(
		saved.map( ( role ) => [ role.name, role.caps ] )
	);

	return roles.reduce(
		( sum, role ) =>
			sum +
			Object.keys( role.caps ).filter(
				( cap ) =>
					!! role.caps[ cap ] !== !! before[ role.name ]?.[ cap ]
			).length,
		0
	);
}

/**
 * What to send: each role that can be changed, with the capabilities ticked.
 *
 * @param {Object[]} roles Rows.
 * @return {Object<string, string[]>} Role name => capabilities.
 */
export function accessPayload( roles ) {
	return Object.fromEntries(
		roles
			.filter( ( role ) => ! role.locked )
			.map( ( role ) => [
				role.name,
				Object.keys( role.caps ).filter( ( cap ) => role.caps[ cap ] ),
			] )
	);
}
