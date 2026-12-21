/**
 * Marks blocks with a block gap of their own, so the fixed styles' gaps leave
 * them alone in the canvas. PHP does the same on the site (Render::mark_gap()).
 */
import { addFilter } from '@wordpress/hooks';
import { createHigherOrderComponent } from '@wordpress/compose';

addFilter(
	'editor.BlockListBlock',
	'modal-kit/own-gap',
	createHigherOrderComponent(
		( BlockListBlock ) =>
			function BlockWithOwnGap( props ) {
				const gap = props.attributes?.style?.spacing?.blockGap;

				if ( gap === undefined || gap === null || gap === '' ) {
					return <BlockListBlock { ...props } />;
				}

				return (
					<BlockListBlock
						{ ...props }
						className={ [ props.className, 'mk-own-gap' ]
							.filter( Boolean )
							.join( ' ' ) }
					/>
				);
			},
		'withOwnGap'
	)
);
