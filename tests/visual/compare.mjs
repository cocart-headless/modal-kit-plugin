/**
 * Compares a label's shots with "before" and with an earlier label, using
 * Playwright's own screenshot comparator (the one toHaveScreenshot uses),
 * and writes {SHOTS_PATH}/compare/{label}/index.html: before, after and the
 * difference side by side, grouped into expected and unexpected.
 *
 * Which screens may change is listed per label in tests/visual/expected.json
 * ({ "phase-3": [ "settings-display", "editor-*" ] }). Front-end screens
 * (front-*) must always match before.
 */
import {
	existsSync,
	mkdirSync,
	readFileSync,
	readdirSync,
	writeFileSync,
	copyFileSync,
} from 'node:fs';
import { join } from 'node:path';
import { createRequire } from 'node:module';

/* eslint-disable no-console */

const require = createRequire( import.meta.url );
const { utils } = require( 'playwright-core/lib/coreBundle' );
const { PNG } = require( 'playwright-core/lib/utilsBundle' );

/** Share of pixels that may differ: 0.1%. */
export const MAX_RATIO = 0.001;

const compareImages = utils.getComparator( 'image/png' );

/**
 * Compares two PNG files.
 *
 * @param {string} actualFile   After.
 * @param {string} expectedFile Before.
 * @return {{ ratio: number, same: boolean, diff: Buffer|null, message: string }} Result.
 */
export function compareFiles( actualFile, expectedFile ) {
	const actual = readFileSync( actualFile );
	const expected = readFileSync( expectedFile );
	const result = compareImages( actual, expected, {} );

	if ( ! result ) {
		return { ratio: 0, same: true, diff: null, message: '' };
	}

	const counted = /^(\d+) pixels/.exec( result.errorMessage || '' );

	if ( ! counted ) {
		// A different size.
		return {
			ratio: 1,
			same: false,
			diff: result.diff || null,
			message: result.errorMessage,
		};
	}

	const { width, height } = PNG.sync.read( expected );
	const ratio = Number( counted[ 1 ] ) / ( width * height );

	return {
		ratio,
		same: ratio <= MAX_RATIO,
		diff: result.diff || null,
		message: result.errorMessage,
	};
}

function pngs( folder ) {
	const found = [];

	for ( const viewport of [ 'desktop', 'phone' ] ) {
		const dir = join( folder, viewport );

		if ( ! existsSync( dir ) ) {
			continue;
		}

		for ( const name of readdirSync( dir ) ) {
			if ( name.endsWith( '.png' ) ) {
				found.push( `${ viewport }/${ name.slice( 0, -4 ) }` );
			}
		}
	}

	return found.sort();
}

function matches( patterns, screen ) {
	return patterns.some( ( pattern ) =>
		new RegExp(
			'^' +
				pattern
					.replace( /[.+^${}()|[\]\\]/g, '\\$&' )
					.replace( /\*/g, '.*' ) +
				'$'
		).test( screen )
	);
}

const escape = ( text ) =>
	String( text ).replace(
		/[&<>"]/g,
		( c ) =>
			( { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' } )[ c ]
	);

/**
 * Compares a label with before (and an earlier label) for every set-up.
 *
 * @param {Object} options         Options.
 * @param {string} options.shots   SHOTS_PATH.
 * @param {string} options.label   Label to check.
 * @param {string} options.against Earlier label ('' = none).
 * @param {Object} options.setups  The set-ups from bin/visual.mjs.
 * @param {string} options.root    Repo root.
 * @return {number} Exit code: 1 when anything unexpected differs.
 */
export function compare( { shots, label, against, setups, root } ) {
	if ( ! label ) {
		console.error( 'Give the label to compare.' );
		return 1;
	}

	const expectedFile = join( root, 'tests/visual/expected.json' );
	const allowed = existsSync( expectedFile )
		? JSON.parse( readFileSync( expectedFile, 'utf8' ) )[ label ] || []
		: [];
	const out = join( shots, 'compare', label );
	mkdirSync( out, { recursive: true } );

	const rows = [];
	let unexpected = 0;

	for ( const [ name, config ] of Object.entries( setups ) ) {
		const after = join( shots, label, name );

		if ( ! existsSync( after ) ) {
			continue;
		}

		// "before" against itself (a second baseline run) compares like with like.
		const refs = [
			[ 'before', join( shots, 'before', config.before || name ) ],
		];

		if ( against ) {
			refs.push( [ against, join( shots, against, name ) ] );
		}

		for ( const [ refLabel, ref ] of refs ) {
			if ( ! existsSync( ref ) ) {
				continue;
			}

			const screens = new Set( [ ...pngs( after ), ...pngs( ref ) ] );

			for ( const screen of [ ...screens ].sort() ) {
				const id = screen.split( '/' )[ 1 ];
				const a = join( after, `${ screen }.png` );
				const b = join( ref, `${ screen }.png` );
				const row = { setup: name, ref: refLabel, screen };

				if ( ! existsSync( a ) ) {
					row.state = 'gone';
				} else if ( ! existsSync( b ) ) {
					row.state = 'new';
				} else {
					const result = compareFiles( a, b );
					row.state = result.same ? 'same' : 'changed';
					row.ratio = result.ratio;

					if ( result.diff && ! result.same ) {
						const diffName = `${ name }__${ refLabel }__${ screen.replace( '/', '__' ) }-diff.png`;
						writeFileSync( join( out, diffName ), result.diff );
						row.diff = diffName;
					}
				}

				if ( 'same' !== row.state ) {
					const front = id.startsWith( 'front-' );
					row.expected = ! front && matches( allowed, id );

					if ( ! row.expected ) {
						unexpected++;
					}

					// Copies for the report, so it stands on its own.
					for ( const [ side, src ] of [
						[ 'after', a ],
						[ 'before', b ],
					] ) {
						if ( existsSync( src ) ) {
							const copy = `${ name }__${ refLabel }__${ screen.replace( '/', '__' ) }-${ side }.png`;
							copyFileSync( src, join( out, copy ) );
							row[ side ] = copy;
						}
					}
				}

				rows.push( row );
			}
		}
	}

	writeFileSync(
		join( out, 'results.json' ),
		JSON.stringify( rows, null, '\t' )
	);
	writeFileSync( join( out, 'index.html' ), report( label, rows ) );

	const changed = rows.filter( ( row ) => 'same' !== row.state );
	console.log(
		`${ rows.length } compared: ${ rows.length - changed.length } the same, ${
			changed.length - unexpected
		} changed as expected, ${ unexpected } unexpected.`
	);

	for ( const row of changed.filter( ( item ) => ! item.expected ) ) {
		console.log(
			`  unexpected: ${ row.setup } ${ row.screen } (${ row.state } against ${ row.ref }${
				row.ratio !== undefined
					? `, ${ ( row.ratio * 100 ).toFixed( 3 ) }%`
					: ''
			})`
		);
	}

	console.log( `Report: ${ join( out, 'index.html' ) }` );

	return unexpected ? 1 : 0;
}

function report( label, rows ) {
	const section = ( title, list ) => `
<h2>${ escape( title ) } (${ list.length })</h2>
${ list
	.map(
		( row ) => `<section>
<h3>${ escape( row.setup ) } · ${ escape( row.screen ) } · ${ escape( row.state ) } against ${ escape( row.ref ) }${
			row.ratio !== undefined
				? ` · ${ ( row.ratio * 100 ).toFixed( 3 ) }%`
				: ''
		}</h3>
<div class="row">
${ [ 'before', 'after', 'diff' ]
	.map(
		( side ) =>
			`<figure><figcaption>${ side }</figcaption>${
				row[ side ]
					? `<a href="${ escape( row[ side ] ) }"><img src="${ escape( row[ side ] ) }" alt=""></a>`
					: '<p>—</p>'
			}</figure>`
	)
	.join( '' ) }
</div></section>`
	)
	.join( '' ) }`;

	const changed = rows.filter( ( row ) => 'same' !== row.state );

	return `<!doctype html><meta charset="utf-8"><title>Shots ${ escape( label ) }</title>
<style>body{font:14px/1.4 system-ui;margin:24px}.row{display:grid;grid-template-columns:repeat(3,1fr);gap:12px}img{width:100%;border:1px solid #ccc}figure{margin:0}section{margin:0 0 32px}</style>
<h1>Shots: ${ escape( label ) }</h1>
<p>${ rows.length } compared, ${ rows.length - changed.length } the same.</p>
${ section(
	'Unexpected',
	changed.filter( ( row ) => ! row.expected )
) }
${ section(
	'Expected',
	changed.filter( ( row ) => row.expected )
) }`;
}
