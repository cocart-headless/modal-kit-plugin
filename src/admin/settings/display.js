/**
 * Display: defaults for new modals and advanced options, next to a live
 * preview drawn by the real front end (so it uses the theme's own styles).
 */
import { __ } from '@wordpress/i18n';
import {
	Button,
	RangeControl,
	SelectControl,
	TextControl,
} from '@wordpress/components';
import { useDebounce } from '@wordpress/compose';
import { useContext, useEffect, useRef, useState } from '@wordpress/element';
import { addQueryArgs } from '@wordpress/url';

import schema from '../../../schema/settings.json';
import {
	Choices,
	Help,
	HighlightContext,
	Row,
	Section,
	useSettingsTab,
} from './components';
import { LayoutIcon, dimmingLabels, layoutFacts } from '../../icons/layouts';
import OverlayColor from '../../components/overlay-color';
import { StyleOptions, StyleSelect } from '../../components/style-options';
import { fixedStyles } from '../../styles';

const LAYOUTS = [
	'centered',
	'corner',
	'bar',
	'full',
	'drawer',
	'split',
	'sheet',
	'inline',
];

const MOBILE = [
	[ 'auto', __( 'Automatic (recommended)', 'modal-kit' ) ],
	[ 'sheet', __( 'Bottom sheet', 'modal-kit' ) ],
	[ 'full', __( 'Full screen', 'modal-kit' ) ],
	[ 'centered', __( 'Centered dialog', 'modal-kit' ) ],
	[ 'same', __( 'Same as desktop', 'modal-kit' ) ],
];

const SIZES = [
	[ 's', __( 'Small', 'modal-kit' ) ],
	[ 'm', __( 'Medium', 'modal-kit' ) ],
	[ 'l', __( 'Large', 'modal-kit' ) ],
	[ 'wide', __( 'Wide', 'modal-kit' ) ],
];

// Rows of the Advanced card, so search can open it.
const ADVANCED = [ 'modal-kit-row-breakpoint', 'modal-kit-row-z' ];

// The preview draws the site at these sizes, then scales it to fit.
const DESKTOP = { width: 1280, height: 800 };
const PHONE = { width: 390, height: 844 };

/**
 * Width of an element, kept up to date.
 *
 * @param {Object} ref Element ref.
 * @return {number} Width in px (0 until measured).
 */
function useWidth( ref ) {
	const [ width, setWidth ] = useState( 0 );

	useEffect( () => {
		const node = ref.current;

		if ( ! node ) {
			return;
		}

		const observer = new window.ResizeObserver( ( [ entry ] ) =>
			setWidth( entry.contentRect.width )
		);
		observer.observe( node );

		return () => observer.disconnect();
	}, [ ref ] );

	return width;
}

function Preview( { display } ) {
	const [ device, setDevice ] = useState( 'desktop' );
	const [ src, setSrc ] = useState( '' );
	const [ replays, setReplays ] = useState( 0 );
	const base = window.modalKitSettings?.previewUrl ?? '';
	const frame = useRef();
	const width = useWidth( frame );

	// Desktop: a 1280px page scaled to the column. Phone: a phone scaled to
	// the same frame height.
	const height = Math.max(
		320,
		Math.round( width * ( DESKTOP.height / DESKTOP.width ) )
	);
	const screen = device === 'mobile' ? PHONE : DESKTOP;
	const scale =
		device === 'mobile'
			? Math.min( 1, height / PHONE.height )
			: width / DESKTOP.width;

	const update = useDebounce( ( next ) => setSrc( next ), 400 );

	useEffect( () => {
		update(
			addQueryArgs( base, {
				layout: display.defaultLayout,
				mobile: display.defaultMobile,
				size: display.defaultSize,
				style: display.defaultStyle,
				accent: display.defaultAccent,
				accentColor: display.defaultAccentColor,
				fonts: display.defaultFonts,
				overlayColor: display.overlayColor,
				overlayCustomColor: display.overlayCustomColor,
				overlayOpacity: display.overlayOpacity,
				closeLabel: display.closeLabelVisible ? 1 : 0,
			} )
		);
	}, [ base, display, update ] );

	return (
		<div className="modal-kit-preview">
			<div className="modal-kit-preview__bar">
				<strong>{ __( 'Preview', 'modal-kit' ) }</strong>
				<Button
					variant="tertiary"
					size="compact"
					onClick={ () => setReplays( replays + 1 ) }
				>
					{ __( 'Replay', 'modal-kit' ) }
				</Button>
				<div
					className="modal-kit-preview__devices"
					role="group"
					aria-label={ __( 'Device', 'modal-kit' ) }
				>
					<Button
						size="compact"
						isPressed={ device === 'desktop' }
						onClick={ () => setDevice( 'desktop' ) }
					>
						{ __( 'Desktop', 'modal-kit' ) }
					</Button>
					<Button
						size="compact"
						isPressed={ device === 'mobile' }
						onClick={ () => setDevice( 'mobile' ) }
					>
						{ __( 'Phone', 'modal-kit' ) }
					</Button>
				</div>
			</div>
			<div
				ref={ frame }
				className={ `modal-kit-preview__frame is-${ device }` }
				style={ { height } }
			>
				{ src && width > 0 && (
					<iframe
						key={ replays }
						title={ __(
							'Preview of a modal with these defaults',
							'modal-kit'
						) }
						src={ src }
						// A picture of the result: its modal must not take
						// focus from the settings, so nothing in it is
						// focusable (a tabindex of -1 would hide only the frame).
						ref={ ( node ) => node?.setAttribute( 'inert', '' ) }
						style={ {
							width: screen.width,
							// Desktop: as tall as the frame once scaled, so a
							// narrow column shows more page instead of a gap.
							height:
								device === 'mobile'
									? screen.height
									: Math.ceil( height / scale ),
							transform: `scale(${ scale })`,
						} }
					/>
				) }
			</div>
			<p className="description">
				{ __(
					'Drawn by your site, with your theme’s fonts and colors.',
					'modal-kit'
				) }
			</p>
		</div>
	);
}

export default function Display() {
	const [ display, update ] = useSettingsTab( 'display' );
	const highlight = useContext( HighlightContext );
	const defaults = schema.display.default;
	const [ advanced, setAdvanced ] = useState(
		() =>
			display.breakpoint !== defaults.breakpoint ||
			display.zIndex !== defaults.zIndex
	);
	const palette = window.modalKitSettings?.palette ?? [];
	const origins = palette.length
		? [ { name: __( 'Theme', 'modal-kit' ), colors: palette } ]
		: [];

	useEffect( () => {
		if ( ADVANCED.includes( highlight ) ) {
			setAdvanced( true );
		}
	}, [ highlight ] );

	return (
		<div className="modal-kit-display">
			<div className="modal-kit-display__form">
				<Section
					id="modal-kit-card-defaults"
					title={ __( 'Defaults for new modals', 'modal-kit' ) }
					description={ __(
						'Each modal can change these in its sidebar. Changing a default doesn’t change existing modals.',
						'modal-kit'
					) }
				>
					<Row
						label={ __( 'Layout', 'modal-kit' ) }
						anchor="modal-kit-row-layout"
					>
						<fieldset className="modal-kit-layouts">
							<legend className="screen-reader-text">
								{ __( 'Layout', 'modal-kit' ) }
							</legend>
							{ LAYOUTS.map( ( value ) => (
								<label
									key={ value }
									htmlFor={ `modal-kit-layout-${ value }` }
									className={ `modal-kit-layout${
										display.defaultLayout === value
											? ' is-active'
											: ''
									}` }
								>
									<input
										id={ `modal-kit-layout-${ value }` }
										type="radio"
										name="modal-kit-layout"
										value={ value }
										checked={
											display.defaultLayout === value
										}
										onChange={ () =>
											update( { defaultLayout: value } )
										}
									/>
									<LayoutIcon layout={ value } />
									<span className="modal-kit-layout__name">
										{ layoutFacts( value ).label }
									</span>
									<span className="modal-kit-layout__dims">
										{
											dimmingLabels()[
												layoutFacts( value ).dims
													? 'dims'
													: 'usable'
											]
										}
									</span>
								</label>
							) ) }
						</fieldset>
					</Row>
					<Row
						label={ __( 'On phones', 'modal-kit' ) }
						htmlFor="modal-kit-mobile"
						anchor="modal-kit-row-mobile"
					>
						<SelectControl
							__next40pxDefaultSize
							__nextHasNoMarginBottom
							id="modal-kit-mobile"
							value={ display.defaultMobile }
							options={ MOBILE.map( ( [ value, label ] ) => ( {
								value,
								label,
							} ) ) }
							onChange={ ( defaultMobile ) =>
								update( { defaultMobile } )
							}
						/>
						{ display.defaultMobile === 'auto' && (
							<Help>
								{ __(
									'Each layout uses its own phone version: a split becomes a bottom sheet, a corner a small toast, and a bar sits at the bottom. The others keep their layout.',
									'modal-kit'
								) }
							</Help>
						) }
					</Row>
					<Row
						label={ __( 'Size', 'modal-kit' ) }
						anchor="modal-kit-row-size"
					>
						<div
							className="modal-kit-segmented"
							role="radiogroup"
							aria-label={ __( 'Size', 'modal-kit' ) }
						>
							{ SIZES.map( ( [ value, label ] ) => (
								<Button
									key={ value }
									role="radio"
									aria-checked={
										display.defaultSize === value
									}
									// The pressed look without aria-pressed,
									// which a radio doesn't take.
									className={
										display.defaultSize === value
											? 'is-pressed'
											: undefined
									}
									onClick={ () =>
										update( { defaultSize: value } )
									}
									__next40pxDefaultSize
								>
									{ label }
								</Button>
							) ) }
						</div>
						<Help>
							{ __(
								'Medium is your theme’s content width and Wide its wide width. Small is narrower, and Large sits between the two.',
								'modal-kit'
							) }
						</Help>
					</Row>
					<Row
						label={ __( 'Style', 'modal-kit' ) }
						htmlFor="modal-kit-style"
						anchor="modal-kit-row-style"
					>
						<StyleSelect
							id="modal-kit-style"
							value={ display.defaultStyle }
							onChange={ ( defaultStyle ) =>
								update( { defaultStyle } )
							}
						/>
					</Row>
					<StyleOptions
						styleSlug={ display.defaultStyle }
						value={ {
							accent: display.defaultAccent,
							accentColor: display.defaultAccentColor,
							fonts: display.defaultFonts,
						} }
						colors={ origins }
						themePrimary={
							window.modalKitSettings?.themePrimary ?? ''
						}
						onChange={ ( changes ) =>
							update( {
								...( 'accent' in changes && {
									defaultAccent: changes.accent,
								} ),
								...( 'accentColor' in changes && {
									defaultAccentColor: changes.accentColor,
								} ),
								...( 'fonts' in changes && {
									defaultFonts: changes.fonts,
								} ),
							} )
						}
						renderRow={ ( label, control ) => (
							<Row key={ label } label={ label }>
								{ control }
							</Row>
						) }
					/>
					<Row
						label={ __( 'Overlay', 'modal-kit' ) }
						anchor="modal-kit-row-overlay"
					>
						<div className="modal-kit-overlay-field">
							<OverlayColor
								origins={ origins }
								color={ display.overlayColor }
								customColor={ display.overlayCustomColor }
								placement="bottom-start"
								onChange={ ( { color, customColor } ) =>
									update( {
										overlayColor: color,
										overlayCustomColor: customColor,
									} )
								}
							/>
							<RangeControl
								__next40pxDefaultSize
								__nextHasNoMarginBottom
								label={ __( 'Opacity', 'modal-kit' ) }
								value={ display.overlayOpacity }
								min={ 0 }
								max={ 100 }
								onChange={ ( overlayOpacity ) =>
									update( {
										overlayOpacity: overlayOpacity ?? 45,
									} )
								}
							/>
						</div>
						<Help>
							{ fixedStyles()[ display.defaultStyle ]
								? __(
										'Your theme’s colors, or any color with the picker. Leave empty to use the style’s overlay color.',
										'modal-kit'
									)
								: __(
										'Your theme’s colors, or any color with the picker. Leave empty to use the text color.',
										'modal-kit'
									) }
						</Help>
					</Row>
					<Row
						label={ __( 'Close button', 'modal-kit' ) }
						anchor="modal-kit-row-close"
					>
						<Choices
							label={ __( 'Close button', 'modal-kit' ) }
							name="modal-kit-close-button"
							selected={
								display.closeLabelVisible ? 'label' : 'icon'
							}
							options={ [
								{
									value: 'icon',
									label: __( 'Icon (×)', 'modal-kit' ),
									help: __(
										'Screen readers hear the label from Accessibility.',
										'modal-kit'
									),
								},
								{
									value: 'label',
									label: __(
										'Icon and the word “Close”',
										'modal-kit'
									),
									help: __(
										'Easier to spot for some visitors.',
										'modal-kit'
									),
								},
							] }
							onChange={ ( choice ) =>
								update( {
									closeLabelVisible: choice === 'label',
								} )
							}
						/>
					</Row>
					<Row
						label={ __( 'Animation', 'modal-kit' ) }
						htmlFor="modal-kit-animation"
						anchor="modal-kit-row-animation"
					>
						<SelectControl
							__next40pxDefaultSize
							__nextHasNoMarginBottom
							id="modal-kit-animation"
							value={ display.animation }
							options={ [
								{
									value: 'fade-rise',
									label: __( 'Fade and rise', 'modal-kit' ),
								},
								{
									value: 'fade',
									label: __( 'Fade', 'modal-kit' ),
								},
								{
									value: 'none',
									label: __( 'None', 'modal-kit' ),
								},
							] }
							onChange={ ( animation ) =>
								update( { animation } )
							}
						/>
						<Help>
							{ __(
								'Visitors who ask for reduced motion get the Reduced motion choice from Accessibility instead.',
								'modal-kit'
							) }
						</Help>
					</Row>
				</Section>

				<Section
					id="modal-kit-card-advanced"
					title={ __( 'Advanced', 'modal-kit' ) }
				>
					<Button
						className="modal-kit-disclosure"
						aria-expanded={ advanced }
						aria-controls="modal-kit-advanced"
						icon={
							advanced ? 'arrow-down-alt2' : 'arrow-right-alt2'
						}
						onClick={ () => setAdvanced( ! advanced ) }
						__next40pxDefaultSize
					>
						{ __( 'Breakpoint and stacking', 'modal-kit' ) }
						<span className="modal-kit-disclosure__hint">
							{ __(
								'Only if something looks wrong',
								'modal-kit'
							) }
						</span>
					</Button>
					<div id="modal-kit-advanced" hidden={ ! advanced }>
						<Row
							label={ __( 'Phone breakpoint', 'modal-kit' ) }
							htmlFor="modal-kit-breakpoint"
							anchor="modal-kit-row-breakpoint"
						>
							<div className="modal-kit-inline-field">
								<TextControl
									__next40pxDefaultSize
									__nextHasNoMarginBottom
									id="modal-kit-breakpoint"
									type="number"
									min={ 320 }
									max={ 1200 }
									className="small-text"
									value={ display.breakpoint }
									onChange={ ( breakpoint ) =>
										update( {
											breakpoint: Math.min(
												1200,
												Math.max(
													320,
													parseInt(
														breakpoint,
														10
													) || 600
												)
											),
										} )
									}
								/>
								<span>{ __( 'px', 'modal-kit' ) }</span>
							</div>
							<Help>
								{ __(
									'Below this width, modals use their phone layout.',
									'modal-kit'
								) }
							</Help>
						</Row>
						<Row
							label={ __( 'Stacking (z-index)', 'modal-kit' ) }
							htmlFor="modal-kit-z"
							anchor="modal-kit-row-z"
						>
							<TextControl
								__next40pxDefaultSize
								__nextHasNoMarginBottom
								id="modal-kit-z"
								type="number"
								min={ 1 }
								className="regular-text"
								value={ display.zIndex }
								onChange={ ( zIndex ) =>
									update( {
										zIndex: Math.max(
											1,
											parseInt( zIndex, 10 ) || 100000
										),
									} )
								}
							/>
							<Help>
								{ __(
									'Raise this only if your theme’s sticky header covers modals.',
									'modal-kit'
								) }
							</Help>
						</Row>
					</div>
				</Section>
			</div>
			<aside
				className="modal-kit-display__preview"
				aria-label={ __( 'Preview', 'modal-kit' ) }
			>
				<Preview display={ display } />
			</aside>
		</div>
	);
}
