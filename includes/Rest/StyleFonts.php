<?php
/**
 * Google fonts for imported styles.
 *
 * @package ModalKit
 */

namespace ModalKit\Rest;

use ModalKit\Styles;
use WP_Error;
use WP_REST_Request;
use WP_REST_Server;

defined( 'ABSPATH' ) || exit;

/**
 * Finds the fonts a style needs in WordPress's own Google Fonts collection,
 * and turns a font on once the import dialog has added it to the Font
 * Library through WordPress's font endpoints.
 */
final class StyleFonts {

	/**
	 * WordPress's collection of Google fonts.
	 */
	const COLLECTION = 'google-fonts';

	/**
	 * Registers hooks.
	 *
	 * @return void
	 */
	public function register_hooks() {
		add_action( 'rest_api_init', array( $this, 'routes' ) );
	}

	/**
	 * Whether the user may import styles and add fonts to the site.
	 *
	 * @return bool
	 */
	public function can_install() {
		return \ModalKit\Admin\SettingsPage::can_manage() && current_user_can( 'edit_theme_options' );
	}

	/**
	 * REST routes.
	 *
	 * @return void
	 */
	public function routes() {
		$name = array(
			'type'      => 'string',
			'maxLength' => 200,
			'default'   => '',
		);

		register_rest_route(
			StyleLibrary::REST_NAMESPACE,
			'/style-fonts',
			array(
				array(
					'methods'             => WP_REST_Server::READABLE,
					'permission_callback' => array( $this, 'can_install' ),
					'callback'            => array( $this, 'find' ),
					'args'                => array(
						'head'   => $name,
						'body'   => $name,
						'weight' => array(
							'type'    => 'integer',
							'minimum' => 1,
							'maximum' => 1000,
							'default' => 600,
						),
					),
				),
				array(
					'methods'             => WP_REST_Server::CREATABLE,
					'permission_callback' => array( $this, 'can_install' ),
					'callback'            => array( $this, 'turn_on' ),
					'args'                => array(
						'family' => array(
							'type'     => 'integer',
							'minimum'  => 1,
							'required' => true,
						),
					),
				),
			)
		);
	}

	/**
	 * The missing fonts of a style that Google Fonts has, with only the files
	 * the style uses. A font that isn't there is left out.
	 *
	 * @param WP_REST_Request $request Request.
	 * @return \WP_REST_Response
	 */
	public function find( WP_REST_Request $request ) {
		$font = array(
			'head'        => (string) $request['head'],
			'body'        => (string) $request['body'],
			'head-weight' => (int) $request['weight'],
		);

		$missing = wp_list_pluck( Styles::missing_fonts( array( 'font' => $font ) ), 'font' );
		$found   = array();

		// Without a place to turn fonts on, installing one would change nothing.
		if ( $missing && self::global_styles_id() ) {
			$families = self::collection();

			foreach ( self::weights( $font ) as $name => $weights ) {
				$family = in_array( $name, $missing, true ) ? ( $families[ strtolower( $name ) ] ?? null ) : null;

				if ( $family ) {
					$found[] = array(
						// The style's spelling, which the dialog matches on.
						'font'       => $name,
						'name'       => (string) $family['name'],
						'slug'       => (string) $family['slug'],
						'fontFamily' => (string) $family['fontFamily'],
						'fontFace'   => self::faces( (array) ( $family['fontFace'] ?? array() ), $weights ),
					);
				}
			}
		}

		return rest_ensure_response(
			array(
				'fonts' => array_values(
					array_filter(
						$found,
						static function ( $family ) {
							return (bool) $family['fontFace'];
						}
					)
				),
			)
		);
	}

	/**
	 * The weights a style needs of each of its fonts: the heading weight, plus
	 * regular and semi-bold for text and buttons.
	 *
	 * @param array<string, mixed> $font The style's `font` tokens.
	 * @return array<string, int[]> Font name => weights.
	 */
	public static function weights( $font ) {
		$needs = array();
		$head  = Styles::first_family( (string) ( $font['head'] ?? '' ) );
		$body  = Styles::first_family( (string) ( $font['body'] ?? '' ) );

		if ( '' !== $head ) {
			$needs[ $head ] = array( (int) ( $font['head-weight'] ?? 600 ) );
		}

		if ( '' !== $body ) {
			$needs[ $body ] = array_values( array_unique( array_merge( $needs[ $body ] ?? array(), array( 400, 600 ) ) ) );
		}

		return $needs;
	}

	/**
	 * The upright files for some weights, or the nearest weight the font has.
	 *
	 * @param array<int, array<string, mixed>> $faces   Every file of the family.
	 * @param int[]                            $weights Weights wanted.
	 * @return array<int, array<string, string>>
	 */
	public static function faces( $faces, $weights ) {
		$picked = array();

		foreach ( $weights as $weight ) {
			$best = null;
			$gap  = PHP_INT_MAX;

			foreach ( $faces as $face ) {
				$src = $face['src'] ?? '';
				$src = is_array( $src ) ? (string) reset( $src ) : (string) $src;

				if ( 'normal' !== ( $face['fontStyle'] ?? 'normal' ) || 0 !== strpos( $src, 'https://' ) ) {
					continue;
				}

				$range = array_map( 'intval', explode( ' ', (string) ( $face['fontWeight'] ?? '400' ) ) );
				$away  = max( 0, min( $range ) - $weight, $weight - max( $range ) );

				if ( $away < $gap ) {
					$gap  = $away;
					$best = array(
						'src'        => $src,
						'fontWeight' => (string) ( $face['fontWeight'] ?? '400' ),
						'fontStyle'  => 'normal',
						'fontFamily' => (string) ( $face['fontFamily'] ?? '' ),
					);
				}
			}

			if ( $best ) {
				$picked[ $best['src'] ] = $best;
			}
		}

		return array_values( $picked );
	}

	/**
	 * Turns a Font Library family on for the site, so WordPress prints its
	 * font files on every page. Other fonts stay as they are.
	 *
	 * @param WP_REST_Request $request Request.
	 * @return \WP_REST_Response|WP_Error
	 */
	public function turn_on( WP_REST_Request $request ) {
		$post   = get_post( (int) $request['family'] );
		$styles = self::global_styles_id();
		$family = $post && 'wp_font_family' === $post->post_type ? json_decode( $post->post_content, true ) : null;

		if ( ! $post || ! is_array( $family ) || ! $styles ) {
			return new WP_Error( 'modal_kit_font', __( 'This font couldn’t be turned on.', 'modal-kit' ), array( 'status' => 404 ) );
		}

		$faces = array();

		foreach ( get_children(
			array(
				'post_parent' => $post->ID,
				'post_type'   => 'wp_font_face',
				'order'       => 'ASC',
			)
		) as $child ) {
			$face = json_decode( $child->post_content, true );

			if ( is_array( $face ) ) {
				unset( $face['preview'] );
				$faces[] = $face;
			}
		}

		if ( ! $faces ) {
			return new WP_Error( 'modal_kit_font', __( 'This font couldn’t be turned on.', 'modal-kit' ), array( 'status' => 409 ) );
		}

		$entry = array(
			'name'       => $post->post_title,
			'slug'       => $post->post_name,
			'fontFamily' => (string) ( $family['fontFamily'] ?? $post->post_title ),
			'fontFace'   => $faces,
		);

		$config   = json_decode( (string) get_post_field( 'post_content', $styles, 'raw' ), true );
		$settings = is_array( $config ) ? (array) ( $config['settings'] ?? array() ) : array();
		$families = (array) ( $settings['typography']['fontFamilies'] ?? array() );
		// A plain list, without origins, is the site's own fonts.
		$families = isset( $families[0] ) ? array( 'custom' => $families ) : $families;

		$families['custom'] = array_values(
			array_filter(
				(array) ( $families['custom'] ?? array() ),
				static function ( $item ) use ( $entry ) {
					return is_array( $item ) && ( $item['slug'] ?? '' ) !== $entry['slug'];
				}
			)
		);

		$families['custom'][] = $entry;

		$settings['typography']['fontFamilies'] = $families;

		$update = new WP_REST_Request( 'POST', '/wp/v2/global-styles/' . $styles );
		$update->set_param( 'settings', $settings );
		$response = rest_do_request( $update );

		if ( $response->is_error() ) {
			return $response->as_error();
		}

		wp_clean_theme_json_cache();

		return rest_ensure_response( array( 'font' => $entry['name'] ) );
	}

	/**
	 * Where the site's own font choices are kept for this theme, or 0 when
	 * this theme can't have any.
	 *
	 * @return int
	 */
	private static function global_styles_id() {
		return post_type_exists( 'wp_font_family' ) ? (int) \WP_Theme_JSON_Resolver::get_user_global_styles_post_id() : 0;
	}

	/**
	 * WordPress's Google fonts by lowercase name. Empty when the collection
	 * was taken off the site or can't be reached.
	 *
	 * @return array<string, array<string, mixed>>
	 */
	private static function collection() {
		$collection = \WP_Font_Library::get_instance()->get_font_collection( self::COLLECTION );
		$data       = $collection ? $collection->get_data() : array();
		$list       = array();

		if ( is_wp_error( $data ) ) {
			return $list;
		}

		foreach ( (array) ( $data['font_families'] ?? array() ) as $item ) {
			$family = $item['font_family_settings'] ?? null;

			if ( isset( $family['name'], $family['slug'], $family['fontFamily'] ) ) {
				$list[ strtolower( $family['name'] ) ] = $family;
			}
		}

		return $list;
	}
}
