/**
 * Adds a font to the site's Font Library, the way WordPress's own Fonts
 * screen does: the browser downloads the files once, WordPress keeps them, and
 * the font is turned on. Visitors get it from the site.
 */
import apiFetch from '@wordpress/api-fetch';
import { addQueryArgs } from '@wordpress/url';

/**
 * The fonts of a style that Google Fonts has.
 *
 * @param {Object} font The style's `font` tokens.
 * @return {Promise<Object[]>} Families with the files the style uses.
 */
export async function findFonts( font ) {
	const { fonts } = await apiFetch( {
		path: addQueryArgs( '/modal-kit/v1/style-fonts', {
			head: font.head ?? '',
			body: font.body ?? '',
			weight: Number( font[ 'head-weight' ] ) || 600,
		} ),
	} );

	return fonts;
}

/**
 * The font family in the Font Library: a new one, or the one already there
 * but turned off.
 *
 * @param {Object} font            Family from findFonts().
 * @param {string} font.name       Name.
 * @param {string} font.slug       Slug.
 * @param {string} font.fontFamily CSS font stack.
 * @return {Promise<{id: number, created: boolean}>} Its id.
 */
async function familyOf( { name, slug, fontFamily } ) {
	const there = await apiFetch( {
		path: addQueryArgs( '/wp/v2/font-families', { slug } ),
	} );

	if ( there.length ) {
		return { id: there[ 0 ].id, created: false };
	}

	const body = new window.FormData();
	body.append(
		'font_family_settings',
		JSON.stringify( { name, slug, fontFamily } )
	);

	const { id } = await apiFetch( {
		path: '/wp/v2/font-families',
		method: 'POST',
		body,
	} );

	return { id, created: true };
}

/**
 * Shows a font on the open page, and in the editor's canvas, without a reload.
 *
 * @param {Object}      face Font file details.
 * @param {ArrayBuffer} data The file.
 */
function show( face, data ) {
	const canvas = document.querySelector( 'iframe[name="editor-canvas"]' );

	for ( const view of [ window, canvas?.contentWindow ] ) {
		if ( view?.FontFace ) {
			const added = new view.FontFace( face.fontFamily, data.slice( 0 ), {
				weight: face.fontWeight,
				style: face.fontStyle,
			} );
			view.document.fonts.add( added );
		}
	}
}

/**
 * Installs one font and turns it on. If a step fails, a family added here is
 * taken out again.
 *
 * @param {Object} font Family from findFonts().
 * @return {Promise<void>} Settles once the font is on.
 */
export async function installFont( font ) {
	// Every file first, so a failed download leaves nothing behind.
	const files = await Promise.all(
		font.fontFace.map( async ( face ) => {
			const response = await window.fetch( face.src, {
				credentials: 'omit',
				referrerPolicy: 'no-referrer',
			} );

			if ( ! response.ok ) {
				throw new Error( `${ response.status }` );
			}

			return { face, data: await response.arrayBuffer() };
		} )
	);

	const { id, created } = await familyOf( font );

	try {
		for ( const { face, data } of files ) {
			const name = `${ font.slug }-${ face.fontWeight.replace(
				/\s+/g,
				'-'
			) }.woff2`;
			const body = new window.FormData();
			body.append(
				'font_face_settings',
				JSON.stringify( { ...face, src: 'file' } )
			);
			body.append(
				'file',
				new window.File( [ data ], name, { type: 'font/woff2' } )
			);

			try {
				await apiFetch( {
					path: `/wp/v2/font-families/${ id }/font-faces`,
					method: 'POST',
					body,
				} );
			} catch ( failure ) {
				// A family that was there already can have this weight.
				if ( failure?.code !== 'rest_duplicate_font_face' ) {
					throw failure;
				}
			}
		}

		await apiFetch( {
			path: '/modal-kit/v1/style-fonts',
			method: 'POST',
			data: { family: id },
		} );
	} catch ( failure ) {
		if ( created ) {
			await apiFetch( {
				path: `/wp/v2/font-families/${ id }?force=true`,
				method: 'DELETE',
			} ).catch( () => {} );
		}

		throw failure;
	}

	files.forEach( ( { face, data } ) => show( face, data ) );
}
