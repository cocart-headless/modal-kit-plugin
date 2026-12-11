/**
 * Pieces shared by the Pro preview pages.
 */
import { Button } from '@wordpress/components';
import { __ } from '@wordpress/i18n';

/**
 * The "Sample data" label next to the title.
 *
 * @return {Element} Label.
 */
export function SampleLabel() {
	return (
		<span className="modal-kit-sample-label">
			{ __( 'Sample data', 'modal-kit' ) }
		</span>
	);
}

/**
 * The PRO label.
 *
 * @return {Element} Badge.
 */
export function ProBadge() {
	return (
		<span className="modal-kit-pro-badge">
			{ __( 'Pro', 'modal-kit' ) }
		</span>
	);
}

/**
 * An external link with its new-tab note.
 *
 * @param {Object}  props          Props.
 * @param {string}  props.href     URL.
 * @param {Element} props.children Text.
 * @return {Element} Link.
 */
export function External( { href, children } ) {
	return (
		<a href={ href } target="_blank" rel="noreferrer">
			{ children }
			<span aria-hidden="true"> ↗</span>
			<span className="screen-reader-text">
				{ __( '(opens in a new tab)', 'modal-kit' ) }
			</span>
		</a>
	);
}

/**
 * The Upgrade to Pro button.
 *
 * @param {Object} props      Props.
 * @param {Object} props.data Page data.
 * @return {Element} Button.
 */
export function UpgradeButton( { data } ) {
	return (
		<Button
			variant="primary"
			href={ data.proUrl }
			target="_blank"
			rel="noreferrer"
			__next40pxDefaultSize
		>
			{ __( 'Upgrade to Pro', 'modal-kit' ) }
			<span className="screen-reader-text">
				{ __( '(opens in a new tab)', 'modal-kit' ) }
			</span>
		</Button>
	);
}
