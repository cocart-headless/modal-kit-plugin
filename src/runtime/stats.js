/**
 * Usage counts: queues { type, modal, device } events and sends them to the
 * site with sendBeacon, every 15 seconds and when the page is hidden. Never
 * waits for an answer, so it can't delay a modal; on a copy of the page with
 * nowhere to count, the requests fail quietly.
 */
const MAX = 50;
const queue = [];
let url = '';

function flush() {
	while ( queue.length ) {
		const body = JSON.stringify( { events: queue.splice( 0, MAX ) } );

		if (
			! navigator.sendBeacon?.(
				url,
				new window.Blob( [ body ], { type: 'application/json' } )
			)
		) {
			window
				.fetch( url, {
					method: 'POST',
					keepalive: true,
					headers: { 'Content-Type': 'application/json' },
					body,
				} )
				.catch( () => {} );
		}
	}
}

/**
 * Starts sending.
 *
 * @param {string} endpoint Where the counts go.
 */
export function start( endpoint ) {
	url = endpoint;
	window.setInterval( flush, 15000 );
	window.addEventListener( 'pagehide', flush );
	document.addEventListener( 'visibilitychange', () => {
		if ( document.visibilityState === 'hidden' ) {
			flush();
		}
	} );
}

/**
 * Queues one event.
 *
 * @param {{type: string, modal: number, device: string}} event Event.
 */
export function count( event ) {
	queue.push( event );

	if ( queue.length >= MAX ) {
		flush();
	}
}
