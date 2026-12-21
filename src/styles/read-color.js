/**
 * Reads any CSS color as hex, with the browser's help for what toHex() can't
 * read alone: names, lab(), color(), color-mix() and a theme's var().
 */
import { toHex } from './contrast';

// Neither is a color a theme would give, so one that comes back unchanged
// means the variable isn't set.
const UNSET = [ 'rgb(1, 2, 3)', 'rgb(3, 2, 1)' ];

const known = new Map();

/**
 * The documents a theme's variables may be set in: this one, then the
 * editor's canvas or the Settings preview, which load the theme's styles.
 *
 * @return {Document[]} Documents.
 */
function documents() {
	const frames = [ ...document.querySelectorAll( 'iframe' ) ].map(
		( frame ) => {
			try {
				return frame.contentDocument;
			} catch {
				return null;
			}
		}
	);

	return [ document, ...frames ].filter( ( doc ) => doc?.body );
}

/**
 * A color as one document computes it.
 *
 * @param {Document} doc   Document.
 * @param {string}   color CSS color.
 * @return {string} Computed color, or '' when it has none there.
 */
function computeIn( doc, color ) {
	const outer = doc.createElement( 'div' );
	const inner = doc.createElement( 'div' );
	outer.hidden = true;
	outer.append( inner );
	inner.style.setProperty( 'color', color, 'important' );

	if ( ! inner.style.color ) {
		return '';
	}

	doc.body.append( outer );
	const [ first, second ] = UNSET.map( ( unset ) => {
		outer.style.setProperty( 'color', unset, 'important' );
		return doc.defaultView.getComputedStyle( inner ).color;
	} );
	outer.remove();

	return first === second ? first : '';
}

/**
 * A computed color painted on one pixel and read back as hex.
 *
 * @param {string} color Computed color.
 * @return {string} Hex, or ''.
 */
function paint( color ) {
	const canvas = document.createElement( 'canvas' );
	canvas.width = 1;
	canvas.height = 1;
	const context = canvas.getContext( '2d' );

	if ( ! context ) {
		return '';
	}

	context.fillStyle = color;
	context.fillRect( 0, 0, 1, 1 );
	const [ r, g, b, alpha ] = context.getImageData( 0, 0, 1, 1 ).data;

	return alpha ? toHex( `rgb(${ r }, ${ g }, ${ b })` ) : '';
}

/**
 * A color as #rrggbb.
 *
 * @param {string} color Any CSS color.
 * @return {string} Lowercase hex, or '' when it can't be read.
 */
export function readColor( color ) {
	const hex = toHex( color );

	if ( hex || ! color ) {
		return hex;
	}

	if ( known.has( color ) ) {
		return known.get( color );
	}

	for ( const doc of documents() ) {
		const computed = computeIn( doc, color );
		const read = computed && ( toHex( computed ) || paint( computed ) );

		if ( read ) {
			known.set( color, read );
			return read;
		}
	}

	return '';
}
