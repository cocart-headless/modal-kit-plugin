/**
 * Dashboard entry: renders the app into the page frame. If it fails, the
 * frame's notice links to All Modals.
 */
import domReady from '@wordpress/dom-ready';
import { Component, createRoot } from '@wordpress/element';
import { __ } from '@wordpress/i18n';

import App from './app';
import './style.scss';

/**
 * Shows a short message instead of a blank page if the app throws.
 */
class Boundary extends Component {
	constructor( props ) {
		super( props );
		this.state = { failed: false };
	}

	static getDerivedStateFromError() {
		return { failed: true };
	}

	render() {
		if ( ! this.state.failed ) {
			return this.props.children;
		}

		return (
			<div className="notice notice-error inline">
				<p>
					{ __( 'The Dashboard didn’t load.', 'modal-kit' ) }{ ' ' }
					<a href={ window.modalKitDashboard?.urls?.list }>
						{ __( 'Open All Modals', 'modal-kit' ) }
					</a>
				</p>
			</div>
		);
	}
}

domReady( () => {
	const root = document.getElementById( 'modal-kit-dashboard' );

	if ( root && window.modalKitDashboard ) {
		const tools = document.getElementById( 'modal-kit-dashboard-tools' );
		const options = document.getElementById( 'modal-kit-screen-options' );

		// The app draws its own into these.
		tools?.replaceChildren();
		options?.replaceChildren();

		createRoot( root ).render(
			<Boundary>
				<App />
			</Boundary>
		);
	}
} );
