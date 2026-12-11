/**
 * Accessibility: site-wide defaults that each modal can override in its
 * sidebar.
 */
import { __, _n, sprintf } from '@wordpress/i18n';
import {
	SelectControl,
	TextControl,
	ToggleControl,
} from '@wordpress/components';

import { Choices, Help, Row, Section, useSettingsTab } from './components';

export default function Accessibility() {
	const [ a11y, update ] = useSettingsTab( 'accessibility' );
	const overriding = window.modalKitSettings?.overriding ?? 0;

	return (
		<>
			<Section
				id="modal-kit-card-a11y"
				title={ __( 'Defaults for every modal', 'modal-kit' ) }
				description={ __(
					'Any modal can change these under Accessibility in its sidebar.',
					'modal-kit'
				) }
			>
				<Row
					label={ __( 'Accessible name', 'modal-kit' ) }
					htmlFor="modal-kit-name"
					anchor="modal-kit-row-name"
				>
					<SelectControl
						__next40pxDefaultSize
						__nextHasNoMarginBottom
						id="modal-kit-name"
						value={ a11y.name }
						options={ [
							{
								value: 'heading',
								label: __(
									'The modal’s first heading',
									'modal-kit'
								),
							},
							{
								value: 'title',
								label: __( 'The modal’s title', 'modal-kit' ),
							},
						] }
						onChange={ ( name ) => update( { name } ) }
					/>
					<Help>
						{ __(
							'What screen readers announce when the modal opens.',
							'modal-kit'
						) }
					</Help>
				</Row>
				<Row
					label={ __( 'Focus when opened', 'modal-kit' ) }
					htmlFor="modal-kit-focus"
					anchor="modal-kit-row-focus"
				>
					<SelectControl
						__next40pxDefaultSize
						__nextHasNoMarginBottom
						id="modal-kit-focus"
						value={ a11y.focus }
						options={ [
							{
								value: 'heading',
								label: __( 'The heading', 'modal-kit' ),
							},
							{
								value: 'first-button',
								label: __( 'The first button', 'modal-kit' ),
							},
							{
								value: 'close',
								label: __( 'The close button', 'modal-kit' ),
							},
						] }
						onChange={ ( focus ) => update( { focus } ) }
					/>
					<Help>
						{ __(
							'Fields and buttons can be chosen per modal.',
							'modal-kit'
						) }
					</Help>
				</Row>
				<Row
					label={ __( 'Close button label', 'modal-kit' ) }
					htmlFor="modal-kit-close-label"
					anchor="modal-kit-row-close-label"
				>
					<TextControl
						__next40pxDefaultSize
						__nextHasNoMarginBottom
						id="modal-kit-close-label"
						className="regular-text"
						placeholder={ __( 'Close', 'modal-kit' ) }
						value={ a11y.closeLabel }
						onChange={ ( closeLabel ) => update( { closeLabel } ) }
					/>
					<Help>
						{ __(
							'Read aloud for the × button. Leave empty for “Close” in the visitor’s language.',
							'modal-kit'
						) }
					</Help>
				</Row>
				<Row
					label={ __( 'Page behind', 'modal-kit' ) }
					anchor="modal-kit-row-behind"
				>
					<ToggleControl
						__nextHasNoMarginBottom
						label={ __( 'Stop the page scrolling', 'modal-kit' ) }
						help={ __(
							'For layouts with an overlay.',
							'modal-kit'
						) }
						checked={ a11y.lockScroll }
						onChange={ ( lockScroll ) => update( { lockScroll } ) }
					/>
					<ToggleControl
						__nextHasNoMarginBottom
						label={ __(
							'Make the page inert while open',
							'modal-kit'
						) }
						help={ __(
							'Keyboard and screen reader users can’t reach the page behind.',
							'modal-kit'
						) }
						checked={ a11y.inert }
						onChange={ ( inert ) => update( { inert } ) }
					/>
				</Row>
			</Section>

			<Section
				id="modal-kit-card-motion"
				title={ __( 'Motion and timing', 'modal-kit' ) }
			>
				<Row
					label={ __( 'Reduced motion', 'modal-kit' ) }
					anchor="modal-kit-row-motion"
				>
					<Choices
						label={ __( 'Reduced motion', 'modal-kit' ) }
						name="modal-kit-reduced-motion"
						selected={ a11y.reducedMotion }
						options={ [
							{
								value: 'fade',
								label: __( 'A simple fade', 'modal-kit' ),
								recommended: true,
							},
							{
								value: 'none',
								label: __( 'No animation at all', 'modal-kit' ),
							},
						] }
						onChange={ ( reducedMotion ) =>
							update( { reducedMotion } )
						}
					/>
					<Help>
						{ __(
							'Used when the visitor’s device asks for reduced motion.',
							'modal-kit'
						) }
					</Help>
				</Row>
				<Row
					label={ __( 'Auto-close', 'modal-kit' ) }
					anchor="modal-kit-row-auto-close"
				>
					<ToggleControl
						__nextHasNoMarginBottom
						label={ __(
							'Allow modals to close on a timer',
							'modal-kit'
						) }
						help={ __(
							'Off by default. When allowed, visitors get a pause button (WCAG 2.2.1).',
							'modal-kit'
						) }
						checked={ a11y.allowAutoClose }
						onChange={ ( allowAutoClose ) =>
							update( { allowAutoClose } )
						}
					/>
				</Row>
			</Section>

			<p className="modal-kit-settings__footnote">
				{ sprintf(
					/* translators: %d: number of modals. */
					_n(
						'%d modal changes these defaults in its sidebar. Changed modals are marked with a blue dot.',
						'%d modals change these defaults in their sidebars. Changed modals are marked with a blue dot.',
						overriding,
						'modal-kit'
					),
					overriding
				) }
			</p>
		</>
	);
}
