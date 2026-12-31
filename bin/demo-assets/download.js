/**
 * The free demo's download: a click on a link to the Modal Kit zip starts the
 * download and opens the modal with the install steps, without leaving the
 * demo. A click that opens a new tab, or a page without the modal, downloads
 * as usual.
 */
const ID = 'modal-get-modal-kit';
const ZIP_URL =
	'https://packages.cocartheadless.com/download/latest/modal-kit.zip';

/**
 * Downloads the zip without leaving the page.
 */
function download() {
	const frame = document.createElement( 'iframe' );
	frame.hidden = true;
	frame.src = ZIP_URL;
	document.body.append( frame );
	window.setTimeout( () => frame.remove(), 60000 );
}

document.addEventListener( 'click', ( event ) => {
	const link = event.target.closest?.( 'a[href]' );
	const dialog = document.getElementById( ID );

	if (
		link?.href !== ZIP_URL ||
		! dialog ||
		event.defaultPrevented ||
		event.button !== 0 ||
		event.metaKey ||
		event.ctrlKey ||
		event.shiftKey ||
		event.altKey
	) {
		return;
	}

	event.preventDefault();
	download();

	// "Download again" is in the modal, which is open already.
	if ( ! dialog.contains( link ) ) {
		dialog.dispatchEvent(
			new window.CustomEvent( 'modal-kit:request-open', {
				// A click is an explicit request, like a link: no rules apply.
				detail: { source: 'link', trigger: link },
			} )
		);
	}
} );

// The dashboard's link leads here with the modal's address, which opens it.
if ( window.location.hash === '#' + ID && document.getElementById( ID ) ) {
	download();

	// Reloading the page later doesn't download it again.
	document
		.getElementById( ID )
		.addEventListener(
			'close',
			() =>
				window.history.replaceState(
					window.history.state,
					'',
					window.location.pathname + window.location.search
				),
			{ once: true }
		);
}
