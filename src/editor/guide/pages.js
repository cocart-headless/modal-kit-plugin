/**
 * The editor guide's words: which pages, in order, and what each says. The
 * pictures are drawn in index.js.
 */
import { __, _n, sprintf } from '@wordpress/i18n';

/**
 * The guide's pages for a start.
 *
 * @param {string} source   template:{name}, blank, or '' when unknown.
 * @param {string} template The template's title, when known.
 * @param {number} limit    Automatic opens per page (0 = no limit).
 * @return {Array<{art: string, heading: string, text: string}>} Pages.
 */
export function guideTexts( source, template, limit ) {
	let first;

	if ( source === 'blank' ) {
		first = {
			art: 'blank',
			heading: __( 'A blank modal', 'modal-kit' ),
			text: __(
				'Type / to add a heading, text, buttons or an image. Or open the inserter’s patterns to start from a ready-made section.',
				'modal-kit'
			),
		};
	} else {
		first = {
			art: 'modal',
			heading: __( 'Your modal is ready', 'modal-kit' ),
			text: template
				? sprintf(
						/* translators: %s: template name. */
						__(
							'This is the %s template, built from normal blocks. Click any text or image to change it, just like a post.',
							'modal-kit'
						),
						template
					)
				: __(
						'It’s built from normal blocks. Click any text or image to change it, just like a post.',
						'modal-kit'
					),
		};
	}

	const rules = __(
		'Limit the pages, devices and dates, and how often one visitor sees it. Each has its own section under Triggers.',
		'modal-kit'
	);

	return [
		first,
		{
			art: 'layouts',
			heading: __( 'Pick how it appears', 'modal-kit' ),
			text: __(
				'A dialog, a corner, a drawer, a bottom sheet and more. Change it any time from the layout button above the modal. On phones, it switches to a layout that fits unless you choose otherwise.',
				'modal-kit'
			),
		},
		{
			art: 'triggers',
			heading: __( 'Choose when it opens', 'modal-kit' ),
			text: __(
				'After a few seconds, on scroll, when someone is leaving, or when they click a link to it. Set this in Triggers.',
				'modal-kit'
			),
		},
		{
			art: 'who',
			heading: __( 'Decide who sees it', 'modal-kit' ),
			text:
				limit > 0
					? `${ rules } ${ sprintf(
							/* translators: %d: number of modals. */
							_n(
								'The site-wide limit of %d modal opening by itself per page still applies.',
								'The site-wide limit of %d modals opening by themselves per page still applies.',
								limit,
								'modal-kit'
							),
							limit
						) }`
					: rules,
		},
		{
			art: 'publish',
			heading: __( 'Publish when it’s ready', 'modal-kit' ),
			text: __(
				'Visitors see nothing until you publish. The canvas shows the modal the way visitors will see it, in your theme’s colors and fonts.',
				'modal-kit'
			),
		},
	];
}
