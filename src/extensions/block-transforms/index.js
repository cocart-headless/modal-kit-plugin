/**
 * Keeps Modal Kit's own blocks out of "Transform to".
 *
 * Columns, Details and Group accept any block. For a prize wheel or a form
 * they don't change the block, only wrap it, and they take a step, slide or
 * variant away from the parent it needs.
 */
import { getBlockType } from '@wordpress/blocks';
import { addFilter } from '@wordpress/hooks';

const PREFIX = 'modal-kit/';

/**
 * Whether the selection can't be wrapped: one of Modal Kit's blocks on its
 * own, or any block of ours that only works inside its parent.
 *
 * @param {Object[]} blocks Selected blocks.
 * @return {boolean} Whether to leave the transform out.
 */
export function isExcluded( blocks ) {
	return blocks.some(
		( { name } ) =>
			name.startsWith( PREFIX ) &&
			( blocks.length === 1 || !! getBlockType( name )?.parent )
	);
}

/**
 * Adds the check to every transform that accepts any block.
 *
 * @param {Object} settings Block settings.
 * @param {string} name     Block name.
 * @return {Object} Settings.
 */
export function excludeOwnBlocks( settings, name ) {
	// Before WordPress 7.2 the Group menu item uses this transform too, and
	// would do nothing without it.
	if (
		name === 'core/group' &&
		! window.modalKitEditor?.groupsAnyBlock
	) {
		return settings;
	}

	const from = settings.transforms?.from;

	if ( ! from?.some( ( { blocks } ) => blocks?.includes( '*' ) ) ) {
		return settings;
	}

	return {
		...settings,
		transforms: {
			...settings.transforms,
			from: from.map( ( transform ) =>
				transform.blocks?.includes( '*' )
					? {
							...transform,
							isMatch: ( attributes, blocks ) =>
								! isExcluded( [ blocks ].flat() ) &&
								( transform.isMatch?.( attributes, blocks ) ??
									true ),
						}
					: transform
			),
		},
	};
}

addFilter(
	'blocks.registerBlockType',
	'modal-kit/block-transforms',
	excludeOwnBlocks
);
