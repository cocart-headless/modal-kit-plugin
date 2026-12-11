/**
 * The words the Dashboard's Where they're seen panel shows, kept apart from
 * the panel so they can be tested on their own.
 */
import { __, sprintf } from '@wordpress/i18n';

import { percent } from './format';

/**
 * A modal's click rate on one device, e.g. "5.9% on mobile".
 *
 * @param {Object} row Modal row ({ shown, clicks }).
 * @param {string} id  mobile or desktop.
 * @return {string} Words.
 */
export function rateLine( row, id ) {
	const rate = percent( row.clicks[ id ], row.shown[ id ] );

	return id === 'mobile'
		? /* translators: %s: click rate, e.g. 5.9%. */
			sprintf( __( '%s on mobile', 'modal-kit' ), rate )
		: /* translators: %s: click rate, e.g. 10.2%. */
			sprintf( __( '%s on desktop', 'modal-kit' ), rate );
}
