/**
 * Nothing removed: every item in the 1.0.2 inventory must still be there with
 * the same value. New items are allowed and listed. A change made on purpose
 * is listed in tests/parity/allowed.json ({ "path": "reason" }), where the
 * path is the item's place in the inventory, joined with " › ".
 */
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

/* eslint-disable no-console */

const HERE = dirname( fileURLToPath( import.meta.url ) );

// Lists whose order means nothing and whose items are compared as a set.
const SETS = [
	'optionNames',
	'optionsStored',
	'registeredPages',
	'shortcodes',
	'cronScheduled',
	'cronHooks',
	'cli',
];

// Parts that describe the run, not what the plugins offer.
const SKIP = [ 'versions' ];

const isObject = ( value ) =>
	value !== null && typeof value === 'object' && ! Array.isArray( value );

/**
 * Walks the old inventory and reports what the new one lacks or changed.
 *
 * @param {unknown}  before   Old value.
 * @param {unknown}  after    New value.
 * @param {string[]} path     Where we are.
 * @param {Object[]} problems Collected problems.
 * @param {Object[]} added    Collected additions.
 */
function walk( before, after, path, problems, added ) {
	const where = path.join( ' › ' );

	if ( isObject( before ) ) {
		if ( ! isObject( after ) ) {
			problems.push( { where, what: 'missing or no longer an object' } );
			return;
		}

		for ( const key of Object.keys( before ) ) {
			if ( ! ( key in after ) ) {
				problems.push( {
					where: [ ...path, key ].join( ' › ' ),
					what: 'missing',
				} );
				continue;
			}

			walk(
				before[ key ],
				after[ key ],
				[ ...path, key ],
				problems,
				added
			);
		}

		for ( const key of Object.keys( after ) ) {
			if ( ! ( key in before ) ) {
				added.push( [ ...path, key ].join( ' › ' ) );
			}
		}

		return;
	}

	if (
		Array.isArray( before ) &&
		SETS.includes( path[ 0 ] ) &&
		1 === path.length
	) {
		const now = new Set( Array.isArray( after ) ? after : [] );

		for ( const item of before ) {
			if ( ! now.has( item ) ) {
				problems.push( {
					where: `${ where } › ${ item }`,
					what: 'missing',
				} );
			}
		}

		for ( const item of after || [] ) {
			if ( ! before.includes( item ) ) {
				added.push( `${ where } › ${ item }` );
			}
		}

		return;
	}

	if ( JSON.stringify( before ) !== JSON.stringify( after ) ) {
		problems.push( {
			where,
			what: `was ${ JSON.stringify( before ) }, now ${ JSON.stringify( after ) }`,
		} );
	}
}

/**
 * Compares two inventories.
 *
 * @param {Object} before 1.0.2 inventory.
 * @param {Object} after  Current inventory.
 * @return {number} Exit code.
 */
export function parity( before, after ) {
	const allowedFile = join( HERE, 'allowed.json' );
	const allowed = existsSync( allowedFile )
		? JSON.parse( readFileSync( allowedFile, 'utf8' ) )
		: {};
	const problems = [];
	const added = [];

	for ( const key of Object.keys( before ) ) {
		if ( SKIP.includes( key ) ) {
			continue;
		}

		if ( ! ( key in after ) ) {
			problems.push( { where: key, what: 'missing' } );
			continue;
		}

		walk( before[ key ], after[ key ], [ key ], problems, added );
	}

	for ( const key of Object.keys( after ) ) {
		if ( ! ( key in before ) && ! SKIP.includes( key ) ) {
			added.push( key );
		}
	}

	const failing = problems.filter(
		( problem ) => ! allowed[ problem.where ]
	);
	const excused = problems.filter( ( problem ) => allowed[ problem.where ] );

	console.log( `\nNew since 1.0.2 (${ added.length }):` );
	for ( const item of added ) {
		console.log( `  + ${ item }` );
	}

	if ( excused.length ) {
		console.log( `\nChanged on purpose (${ excused.length }):` );
		for ( const problem of excused ) {
			console.log(
				`  ~ ${ problem.where }: ${ problem.what } (${ allowed[ problem.where ] })`
			);
		}
	}

	if ( failing.length ) {
		console.log(
			`\nMissing or changed since 1.0.2 (${ failing.length }):`
		);
		for ( const problem of failing ) {
			console.log( `  - ${ problem.where }: ${ problem.what }` );
		}
		return 1;
	}

	console.log( '\nEverything in 1.0.2 is still there.' );
	return 0;
}
