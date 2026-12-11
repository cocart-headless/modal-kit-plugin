/**
 * Pro's pages on the free plan: each draws the page it will be from sample
 * data, dimmed and hidden from screen readers, with its own way to upgrade.
 * Nothing is requested from the site.
 */
import domReady from '@wordpress/dom-ready';
import { createRoot } from '@wordpress/element';

import Results from './results';
import Submissions from './submissions';
import Tests from './tests';
import './style.scss';

const PAGES = { results: Results, tests: Tests, submissions: Submissions };

domReady( () => {
	const root = document.getElementById( 'modal-kit-pro-preview' );
	const data = window.modalKitProPreview;
	const Page = PAGES[ data?.page ];

	if ( root && Page ) {
		createRoot( root ).render( <Page data={ data } /> );
	}
} );
