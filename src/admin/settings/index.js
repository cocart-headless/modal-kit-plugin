/**
 * Settings screen entry: renders the app into the page shell. If it fails,
 * the shell's notice links to the classic screen.
 */
import domReady from '@wordpress/dom-ready';
import { createRoot } from '@wordpress/element';

import App, { Boundary } from './app';
import './style.scss';

domReady( () => {
	const root = document.getElementById( 'modal-kit-settings' );

	if ( root ) {
		createRoot( root ).render(
			<Boundary>
				<App />
			</Boundary>
		);
	}
} );
