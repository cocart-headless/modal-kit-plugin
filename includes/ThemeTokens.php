<?php
/**
 * Native design tokens.
 *
 * @package ModalKit
 */

namespace ModalKit;

defined( 'ABSPATH' ) || exit;

/**
 * Reads the active theme's global styles and settings and exposes them as
 * --modal-kit-* custom properties, so the default (Native) style
 * follows the theme without knowing its preset slugs.
 */
final class ThemeTokens {

	/**
	 * Handle of the Modal block's shared stylesheet.
	 */
	const STYLE_HANDLE = 'modal-kit-modal-style';

	/**
	 * Registers hooks.
	 *
	 * @return void
	 */
	public function register_hooks() {
		// After block registration (init, 10) so the style handle exists.
		add_action( 'init', array( $this, 'attach' ), 20 );
	}

	/**
	 * Adds the tokens as inline CSS to the block stylesheet. It loads on the
	 * front end and inside the editor iframe.
	 *
	 * @return void
	 */
	public function attach() {
		if ( wp_style_is( self::STYLE_HANDLE, 'registered' ) ) {
			wp_add_inline_style( self::STYLE_HANDLE, self::css() );
		}
	}

	/**
	 * The :root rule with all tokens.
	 *
	 * @return string
	 */
	public static function css() {
		$declarations = array();

		foreach ( self::tokens() as $name => $value ) {
			$declarations[] = '--modal-kit-' . $name . ':' . $value;
		}

		return ':root{' . implode( ';', $declarations ) . '}' . self::editorial_button();
	}

	/**
	 * Swaps the colors of filled buttons in the Editorial style, when the
	 * theme's own can't be told from the panel. The panel is the theme's text
	 * color, and many themes use that color for their buttons too. Colors set
	 * on a button, its own style, and buttons on a background of their own stay.
	 *
	 * @return string CSS, or '' when the theme's buttons stand out.
	 */
	private static function editorial_button() {
		$ink    = self::resolved_color( 'text' );
		$button = self::button_color();

		if ( ! Styles::rgb( $ink ) || ! Styles::rgb( $button ) ) {
			return '';
		}

		$paper = self::resolved_color( 'background' );
		$solid = self::solid( $ink, $paper );
		$panel = $solid ? $solid : $ink;
		$solid = self::solid( $button, $panel );

		// What WCAG asks of a control against what's around it.
		if ( Styles::contrast( $solid ? $solid : $button, $panel ) >= 3 ) {
			return '';
		}

		$link = '.modal-kit__panel.is-style-editorial:not(#mk-id) .wp-element-button:not(.has-background,.has-text-color,.has-background *,.wp-block-cover *,[class*="is-style-"]:not(.is-style-fill)>*)';

		return $link . '{background-color:var(--mk-ink);color:var(--mk-surface)}'
			. $link . ':is(:hover,:focus-visible){background-color:color-mix(in srgb,var(--mk-ink) 85%,var(--mk-surface))}';
	}

	/**
	 * The background of the theme's filled buttons.
	 *
	 * @return string CSS color, or ''.
	 */
	private static function button_color() {
		$resolve = array( 'transforms' => array( 'resolve-variables' ) );
		$block   = wp_get_global_styles( array( 'color', 'background' ), $resolve + array( 'block_name' => 'core/button' ) );

		if ( is_string( $block ) && '' !== $block ) {
			return $block;
		}

		$element = wp_get_global_styles( array( 'elements', 'button', 'color', 'background' ), $resolve );

		return is_string( $element ) ? $element : '';
	}

	/**
	 * Token values. Missing values fall back inside style.scss.
	 *
	 * @return array<string, string>
	 */
	public static function tokens() {
		$tokens = array(
			'surface' => self::style_value( array( 'color', 'background' ) ),
			'ink'     => self::style_value( array( 'color', 'text' ) ),
			'radius'  => self::radius(),
			'space'   => self::spacing(),
			'shadow'  => self::shadow(),
			'z'       => (string) (int) Settings::value( 'display', 'zIndex' ),
		);

		// Some themes set see-through text, such as 75% black. The Editorial
		// style and the Full screen layout use the text color as their
		// background, which must be solid or the page shows through.
		$surface = self::solid( self::resolved_color( 'background' ), '#fff' );
		$ink     = self::solid( self::resolved_color( 'text' ), $surface ? $surface : self::resolved_color( 'background' ) );

		if ( $surface ) {
			$tokens['surface'] = $surface;
		}

		if ( $ink ) {
			$tokens['ink-solid'] = $ink;
		}

		// The theme's primary color, for the "Theme primary" accent of the
		// fixed styles, with the text that reads on it.
		$primary = self::primary();

		if ( $primary ) {
			$tokens['primary']    = 'var(--wp--preset--color--' . $primary['slug'] . ')';
			$tokens['on-primary'] = Styles::text_on( $primary['color'] );
		}

		/**
		 * Filters the Native style’s tokens (surface, ink, ink-solid, radius,
		 * space, shadow, primary, on-primary). "ink-solid" is only there when
		 * the theme's text color is see-through.
		 *
		 * @param array<string, string> $tokens CSS values.
		 */
		$tokens = (array) apply_filters( 'modal_kit_theme_tokens', $tokens );

		return array_filter(
			array_map( array( __CLASS__, 'sanitize_css_value' ), $tokens ),
			static function ( $value ) {
				return '' !== $value;
			}
		);
	}

	/**
	 * Reads a global style value and converts preset references to CSS.
	 *
	 * @param string[] $path Path in theme.json styles.
	 * @return string
	 */
	private static function style_value( $path ) {
		$value = wp_get_global_styles( $path );

		return is_string( $value ) ? self::to_css( $value ) : '';
	}

	/**
	 * A global style color with its preset replaced by the color itself.
	 *
	 * @param string $name background or text.
	 * @return string
	 */
	private static function resolved_color( $name ) {
		$value = wp_get_global_styles( array( 'color', $name ), array( 'transforms' => array( 'resolve-variables' ) ) );

		return is_string( $value ) ? $value : '';
	}

	/**
	 * The solid color a see-through one appears as on a background.
	 *
	 * @param string $color CSS color.
	 * @param string $under Color behind it. White when it can't be read.
	 * @return string Hex color, or '' when the color is already solid or can't be read.
	 */
	public static function solid( $color, $under ) {
		$color = trim( $color );
		$top   = Styles::rgb( $color );
		$alpha = 1.0;

		if ( ! $top ) {
			return '';
		}

		if ( preg_match( '/^#(?:[0-9a-f]{3}([0-9a-f])|[0-9a-f]{6}([0-9a-f]{2}))$/i', $color, $match ) ) {
			$alpha = isset( $match[2] ) ? hexdec( $match[2] ) / 255 : hexdec( $match[1] ) / 15;
		} elseif ( preg_match( '/^rgba?\((?:[^,\/]+,){3}\s*([\d.]+)(%?)\s*\)$|^rgba?\([^,\/]+\/\s*([\d.]+)(%?)\s*\)$/i', $color, $match ) ) {
			$slash = isset( $match[3] );
			$alpha = (float) $match[ $slash ? 3 : 1 ] / ( '%' === $match[ $slash ? 4 : 2 ] ? 100 : 1 );
		}

		if ( $alpha >= 1 ) {
			return '';
		}

		$below = Styles::rgb( $under );
		$below = $below ? $below : array( 255, 255, 255 );
		$hex   = '#';

		foreach ( $top as $i => $channel ) {
			$hex .= sprintf( '%02x', (int) round( $channel * $alpha + $below[ $i ] * ( 1 - $alpha ) ) );
		}

		return $hex;
	}

	/**
	 * The theme's button radius ("your theme's radius").
	 *
	 * @return string
	 */
	private static function radius() {
		$radius = wp_get_global_styles( array( 'elements', 'button', 'border', 'radius' ) );

		if ( is_array( $radius ) ) {
			$radius = reset( $radius );
		}

		if ( is_numeric( $radius ) ) {
			// A bare number, such as "0": the styles do sums with it in
			// lengths, which a number without a unit breaks.
			return $radius . 'px';
		}

		return is_string( $radius ) ? self::to_css( $radius ) : '';
	}

	/**
	 * The theme's primary color: the first of the usual primary slugs in its
	 * palette (primary, accent-1 in Twenty Twenty-Five, accent, secondary).
	 *
	 * @return array{slug: string, color: string}|null
	 */
	public static function primary() {
		$palette = wp_get_global_settings( array( 'color', 'palette', 'theme' ) );
		$colors  = array();

		foreach ( is_array( $palette ) ? $palette : array() as $entry ) {
			if ( isset( $entry['slug'], $entry['color'] ) ) {
				$colors[ (string) $entry['slug'] ] = (string) $entry['color'];
			}
		}

		foreach ( array( 'primary', 'accent-1', 'accent', 'secondary' ) as $slug ) {
			if ( isset( $colors[ $slug ] ) && Styles::rgb( $colors[ $slug ] ) ) {
				return array(
					'slug'  => $slug,
					'color' => $colors[ $slug ],
				);
			}
		}

		return null;
	}

	/**
	 * A middle spacing preset, used as the panel padding.
	 *
	 * @return string
	 */
	private static function spacing() {
		$sizes = wp_get_global_settings( array( 'spacing', 'spacingSizes' ) );

		foreach ( array( 'theme', 'default' ) as $origin ) {
			if ( ! empty( $sizes[ $origin ] ) && is_array( $sizes[ $origin ] ) ) {
				$list   = array_values( $sizes[ $origin ] );
				$preset = $list[ (int) round( ( count( $list ) - 1 ) * 0.4 ) ];

				return 'var(--wp--preset--spacing--' . sanitize_key( $preset['slug'] ) . ')';
			}
		}

		return '';
	}

	/**
	 * A large shadow preset, if the theme (or core defaults) provides one.
	 *
	 * @return string
	 */
	private static function shadow() {
		$presets = wp_get_global_settings( array( 'shadow', 'presets' ) );
		$slugs   = array();

		foreach ( array( 'theme', 'default' ) as $origin ) {
			if ( ! empty( $presets[ $origin ] ) && is_array( $presets[ $origin ] ) ) {
				$slugs = array_merge( $slugs, wp_list_pluck( $presets[ $origin ], 'slug' ) );
			}
		}

		foreach ( array( 'deep', 'natural', 'large-dark', 'large', 'medium-dark', 'medium' ) as $preferred ) {
			if ( in_array( $preferred, $slugs, true ) ) {
				return 'var(--wp--preset--shadow--' . $preferred . ')';
			}
		}

		return $slugs ? 'var(--wp--preset--shadow--' . sanitize_key( $slugs[0] ) . ')' : '';
	}

	/**
	 * The theme's look as plain values, for the "Follows your theme" tiles in
	 * the editor sidebar, which can't read the canvas's preset variables:
	 * background, text, primary colour, heading font and button corners.
	 *
	 * @return array<string, string>
	 */
	public static function preview() {
		$colors = array();
		$fonts  = array();

		foreach ( array( 'default', 'theme', 'custom' ) as $origin ) {
			foreach ( (array) wp_get_global_settings( array( 'color', 'palette', $origin ) ) as $entry ) {
				if ( is_array( $entry ) && isset( $entry['slug'], $entry['color'] ) ) {
					$colors[ (string) $entry['slug'] ] = (string) $entry['color'];
				}
			}

			foreach ( (array) wp_get_global_settings( array( 'typography', 'fontFamilies', $origin ) ) as $entry ) {
				if ( is_array( $entry ) && isset( $entry['slug'], $entry['fontFamily'] ) ) {
					$fonts[ (string) $entry['slug'] ] = (string) $entry['fontFamily'];
				}
			}
		}

		// "var:preset|color|base" or "var(--wp--preset--color--base)" → its value.
		$resolve = static function ( $value, $kind, $presets ) {
			$value = is_string( $value ) ? $value : '';

			if ( preg_match( '/^var:preset\|' . $kind . '\|([a-z0-9-]+)$|^var\(--wp--preset--' . $kind . '--([a-z0-9-]+)\)$/', $value, $match ) ) {
				$slug = '' !== $match[1] ? $match[1] : ( $match[2] ?? '' );

				return $presets[ $slug ] ?? '';
			}

			return $value;
		};

		$heading = wp_get_global_styles( array( 'elements', 'heading', 'typography', 'fontFamily' ) );
		$body    = wp_get_global_styles( array( 'typography', 'fontFamily' ) );
		$radius  = wp_get_global_styles( array( 'elements', 'button', 'border', 'radius' ) );
		$radius  = is_array( $radius ) ? reset( $radius ) : $radius;
		$radius  = is_string( $radius ) ? $resolve( $radius, 'border-radius', array() ) : '';
		$primary = self::primary();
		$preview = array(
			'surface' => $resolve( wp_get_global_styles( array( 'color', 'background' ) ), 'color', $colors ),
			'ink'     => $resolve( wp_get_global_styles( array( 'color', 'text' ) ), 'color', $colors ),
			'accent'  => $primary ? $primary['color'] : '',
			'head'    => $resolve( is_string( $heading ) && '' !== $heading ? $heading : $body, 'font-family', $fonts ),
			'radius'  => preg_match( '/^\d*\.?\d+(px|rem|em)$/', (string) $radius ) ? (string) $radius : '',
		);

		return array_map(
			static function ( $value ) {
				return self::sanitize_css_value( $value );
			},
			$preview
		);
	}

	/**
	 * Converts "var:preset|color|base" references to CSS custom properties.
	 *
	 * @param string $value theme.json value.
	 * @return string
	 */
	public static function to_css( $value ) {
		if ( 0 === strpos( $value, 'var:' ) ) {
			$parts = explode( '|', substr( $value, 4 ) );

			return 'var(--wp--' . implode( '--', array_map( 'sanitize_key', $parts ) ) . ')';
		}

		return $value;
	}

	/**
	 * Keeps only characters that can appear in a CSS value; drops anything
	 * that could close the rule.
	 *
	 * @param mixed $value Value.
	 * @return string
	 */
	public static function sanitize_css_value( $value ) {
		$value = is_scalar( $value ) ? trim( (string) $value ) : '';

		return preg_match( '/^[\w\s#%.,()+\-\/*"\']*$/', $value ) ? $value : '';
	}
}
