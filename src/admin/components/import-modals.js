/**
 * What both Tools screens share for importing modals: the images checkbox
 * and the message that says how it went.
 */
import { __, _n, sprintf } from '@wordpress/i18n';
import { CheckboxControl } from '@wordpress/components';

/**
 * @param {Object}                     props          Props.
 * @param {boolean}                    props.checked  Whether images are copied.
 * @param {(checked: boolean) => void} props.onChange Changes it.
 * @return {Element} Checkbox.
 */
export function CopyImages( { checked, onChange } ) {
	return (
		<CheckboxControl
			__nextHasNoMarginBottom
			label={ __( 'Copy images to the Media Library', 'modal-kit' ) }
			help={
				checked
					? __(
							'Images are downloaded from the site they’re on now.',
							'modal-kit'
						)
					: __(
							'Images keep loading from the site they’re on now.',
							'modal-kit'
						)
			}
			checked={ checked }
			onChange={ onChange }
		/>
	);
}

/**
 * @param {Object} result What the import returned.
 * @return {string} Message.
 */
export function importMessage( result ) {
	const { copied = 0, failed = 0 } = result.images ?? {};
	const parts = [
		sprintf(
			/* translators: 1: created, 2: updated, 3: skipped. */
			__(
				'Imported: %1$d new, %2$d updated, %3$d skipped.',
				'modal-kit'
			),
			result.created,
			result.updated,
			result.skipped
		),
	];

	if ( copied ) {
		parts.push(
			sprintf(
				/* translators: %d: number of images. */
				_n(
					'%d image added to the Media Library.',
					'%d images added to the Media Library.',
					copied,
					'modal-kit'
				),
				copied
			)
		);
	}

	if ( failed ) {
		parts.push(
			sprintf(
				/* translators: %d: number of images. */
				_n(
					'%d image couldn’t be copied and still loads from its old address.',
					'%d images couldn’t be copied and still load from their old addresses.',
					failed,
					'modal-kit'
				),
				failed
			)
		);
	}

	if ( result.settings ) {
		parts.push(
			__( 'Settings imported. Reload to see them.', 'modal-kit' )
		);
	}

	return parts.join( ' ' );
}
