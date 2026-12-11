/**
 * Free-plan notes about Pro: the note in the side column and the strip
 * under the modal table. Both come from listings (`modal_kit_pro_listings`),
 * so they disappear with Pro tips off, and both can be dismissed.
 */
import { Button } from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import { close } from '@wordpress/icons';

import { ProBadge } from './setup';

/**
 * A listing by key, unless dismissed.
 *
 * @param {Object} context Dashboard context.
 * @param {string} key     Listing key.
 * @return {Object|undefined} Listing.
 */
export function listing( context, key ) {
	const now = Math.floor( Date.now() / 1000 );

	return context.data.proListings.find(
		( item ) => item.key === key && ! ( context.dismissed[ key ] > now )
	);
}

/**
 * The Pro note panel's content.
 *
 * @param {Object} props         Props.
 * @param {Object} props.context Dashboard context.
 * @return {Element|null} Note.
 */
export default function ProNote( { context } ) {
	const note = listing( context, 'dashboard-note' );

	if ( ! note ) {
		return null;
	}

	return (
		<div className="modal-kit-pro-note">
			<p className="modal-kit-pro-note__title">
				<strong>{ note.title }</strong> <ProBadge />
			</p>
			<p>{ note.description }</p>
			<a href={ note.url } target="_blank" rel="noreferrer">
				{ note.link } <span aria-hidden="true">→</span>
				<span className="screen-reader-text">
					{ __( '(opens in a new tab)', 'modal-kit' ) }
				</span>
			</a>
			<Button
				className="modal-kit-pro-note__close"
				icon={ close }
				label={ __( 'Not now', 'modal-kit' ) }
				onClick={ () => context.dismiss( 'dashboard-note' ) }
				size="small"
			/>
		</div>
	);
}

/**
 * The strip under the modal table.
 *
 * @param {Object} props         Props.
 * @param {Object} props.context Dashboard context.
 * @return {Element|null} Strip.
 */
export function ProColumns( { context } ) {
	const strip = listing( context, 'dashboard-columns' );

	if ( ! strip ) {
		return null;
	}

	return (
		<div className="modal-kit-pro-strip">
			<ProBadge />
			<ul>
				{ strip.items.map( ( item ) => (
					<li key={ item }>
						{ item } <span aria-hidden="true">—</span>
					</li>
				) ) }
			</ul>
			<a href={ context.data.urls.results }>{ strip.link }</a>
			<Button
				icon={ close }
				label={ __( 'Not now', 'modal-kit' ) }
				onClick={ () => context.dismiss( 'dashboard-columns' ) }
				size="small"
			/>
		</div>
	);
}
