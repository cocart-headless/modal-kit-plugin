<?php
/**
 * Installing an imported style's Google fonts.
 *
 * @package ModalKit
 */

use ModalKit\Rest\StyleFonts;
use ModalKit\Styles;

/**
 * @covers \ModalKit\Rest\StyleFonts
 * @covers \ModalKit\Styles
 */
class StyleFontsTest extends WP_UnitTestCase {

	public function set_up() {
		parent::set_up();

		rest_get_server();
		wp_set_current_user( self::factory()->user->create( array( 'role' => 'administrator' ) ) );
		add_filter( 'pre_http_request', array( $this, 'collection' ), 10, 3 );
	}

	public function tear_down() {
		wp_clean_theme_json_cache();

		parent::tear_down();
	}

	/**
	 * A small Google Fonts collection, so tests need no network.
	 *
	 * @param mixed  $response Response.
	 * @param array  $args     Arguments.
	 * @param string $url      Address.
	 * @return mixed
	 */
	public function collection( $response, $args, $url ) {
		if ( false === strpos( $url, '/collections/google-fonts' ) ) {
			return $response;
		}

		$faces = array();

		foreach ( array( '400', '500', '600', '700' ) as $weight ) {
			foreach ( array( 'normal', 'italic' ) as $style ) {
				$faces[] = array(
					'src'        => "https://fonts.gstatic.com/s/lora/{$weight}-{$style}.woff2",
					'fontWeight' => $weight,
					'fontStyle'  => $style,
					'fontFamily' => 'Lora',
				);
			}
		}

		return array(
			'headers'  => array(),
			'cookies'  => array(),
			'response' => array(
				'code'    => 200,
				'message' => 'OK',
			),
			'body'     => wp_json_encode(
				array(
					'font_families' => array(
						array(
							'font_family_settings' => array(
								'name'       => 'Lora',
								'slug'       => 'lora',
								'fontFamily' => 'Lora, serif',
								'fontFace'   => $faces,
							),
							'categories'           => array( 'serif' ),
						),
					),
				)
			),
		);
	}

	/**
	 * A request to /style-fonts.
	 *
	 * @param string               $method Method.
	 * @param array<string, mixed> $params Params.
	 * @return WP_REST_Response
	 */
	private function call( $method, $params ) {
		$request = new WP_REST_Request( $method, '/modal-kit/v1/style-fonts' );

		foreach ( $params as $key => $value ) {
			$request->set_param( $key, $value );
		}

		return rest_do_request( $request );
	}

	/**
	 * Adds a family with one file to the Font Library, turned off.
	 *
	 * @return int Its id.
	 */
	private function install() {
		$family = self::factory()->post->create(
			array(
				'post_type'    => 'wp_font_family',
				'post_title'   => 'Lora',
				'post_name'    => 'lora',
				'post_content' => wp_json_encode( array( 'fontFamily' => 'Lora, serif' ) ),
			)
		);

		self::factory()->post->create(
			array(
				'post_type'    => 'wp_font_face',
				'post_parent'  => $family,
				'post_content' => wp_json_encode(
					array(
						'fontFamily' => 'Lora',
						'fontWeight' => '400',
						'fontStyle'  => 'normal',
						'src'        => 'http://example.org/wp-content/uploads/fonts/lora-400.woff2',
					)
				),
			)
		);

		return $family;
	}

	public function test_finds_only_the_files_the_style_uses() {
		$fonts = $this->call(
			'GET',
			array(
				'head'   => "'Lora', serif",
				'body'   => 'Recoleta, Georgia, serif',
				'weight' => 500,
			)
		)->get_data()['fonts'];

		// Recoleta isn't a Google font: the dialog keeps its warning.
		$this->assertSame( array( 'Lora' ), wp_list_pluck( $fonts, 'font' ) );
		$this->assertSame( array( '500' ), wp_list_pluck( $fonts[0]['fontFace'], 'fontWeight' ) );
		$this->assertSame( 'https://fonts.gstatic.com/s/lora/500-normal.woff2', $fonts[0]['fontFace'][0]['src'] );
	}

	public function test_text_gets_regular_and_semi_bold_and_the_name_matches_in_any_case() {
		$fonts = $this->call(
			'GET',
			array(
				'head'   => 'lora',
				'body'   => 'lora',
				'weight' => 900,
			)
		)->get_data()['fonts'];

		$this->assertSame( 'lora', $fonts[0]['font'] );
		$this->assertSame( 'Lora', $fonts[0]['name'] );
		// 900 isn't there, so the nearest is used.
		$this->assertSame( array( '700', '400', '600' ), wp_list_pluck( $fonts[0]['fontFace'], 'fontWeight' ) );
	}

	public function test_variable_fonts_need_one_file() {
		$faces = array(
			array(
				'src'        => array( 'https://example.org/a.woff2' ),
				'fontWeight' => '100 900',
				'fontStyle'  => 'normal',
				'fontFamily' => 'A',
			),
		);

		$this->assertCount( 1, StyleFonts::faces( $faces, array( 400, 600, 700 ) ) );
	}

	public function test_a_site_that_cannot_reach_the_collection_finds_nothing() {
		remove_filter( 'pre_http_request', array( $this, 'collection' ) );
		wp_unregister_font_collection( 'google-fonts' );

		$response = $this->call( 'GET', array( 'head' => 'Lora, serif' ) );

		_wp_register_default_font_collections();

		$this->assertSame( 200, $response->get_status() );
		$this->assertSame( array(), $response->get_data()['fonts'] );
	}

	public function test_turning_a_font_on_keeps_the_others_and_the_styles() {
		// On a network, WordPress drops some settings when anyone else saves them.
		if ( is_multisite() ) {
			grant_super_admin( get_current_user_id() );
			kses_init();
		}

		$styles = WP_Theme_JSON_Resolver::get_user_global_styles_post_id();
		$mine   = array(
			'name'       => 'Mine',
			'slug'       => 'mine',
			'fontFamily' => 'Mine, serif',
		);

		wp_update_post(
			array(
				'ID'           => $styles,
				'post_content' => wp_slash(
					wp_json_encode(
						array(
							'version'                     => 3,
							'isGlobalStylesUserThemeJSON' => true,
							'styles'                      => array( 'color' => array( 'text' => 'red' ) ),
							'settings'                    => array(
								'typography' => array(
									'dropCap'      => false,
									'fontFamilies' => array( 'custom' => array( $mine ) ),
								),
							),
						)
					)
				),
			)
		);
		wp_clean_theme_json_cache();

		$family = $this->install();

		// In the Font Library but turned off: no page has it yet.
		$this->assertNotContains( 'Lora', Styles::available_fonts() );

		$this->assertSame( 200, $this->call( 'POST', array( 'family' => $family ) )->get_status() );
		// Turning it on twice doesn't list it twice.
		$this->assertSame( 200, $this->call( 'POST', array( 'family' => $family ) )->get_status() );

		$saved = json_decode( get_post( $styles )->post_content, true );

		$this->assertSame( 'red', $saved['styles']['color']['text'] );
		$this->assertFalse( $saved['settings']['typography']['dropCap'] );
		$this->assertSame( array( 'mine', 'lora' ), wp_list_pluck( $saved['settings']['typography']['fontFamilies']['custom'], 'slug' ) );
		$this->assertContains( 'Lora', Styles::available_fonts() );
		$this->assertSame( array(), Styles::missing_fonts( array( 'font' => array( 'head' => 'Lora, serif' ) ) ) );
	}

	public function test_only_a_font_family_with_files_can_be_turned_on() {
		$this->assertSame( 404, $this->call( 'POST', array( 'family' => self::factory()->post->create() ) )->get_status() );

		$empty = self::factory()->post->create(
			array(
				'post_type'    => 'wp_font_family',
				'post_content' => '{"fontFamily":"Empty"}',
			)
		);
		$this->assertSame( 409, $this->call( 'POST', array( 'family' => $empty ) )->get_status() );
	}

	public function test_people_who_cannot_add_fonts_are_refused() {
		wp_set_current_user( self::factory()->user->create( array( 'role' => 'editor' ) ) );

		$this->assertSame( 403, $this->call( 'GET', array( 'head' => 'Lora' ) )->get_status() );
		$this->assertSame( 403, $this->call( 'POST', array( 'family' => 1 ) )->get_status() );
	}

	public function test_fonts_devices_have_are_not_missing() {
		foreach ( array( 'Georgia, "Times New Roman", serif', 'system-ui, -apple-system, sans-serif', 'ui-monospace, Menlo, monospace' ) as $stack ) {
			$this->assertSame( array(), Styles::missing_fonts( array( 'font' => array( 'head' => $stack ) ) ), $stack );
		}
	}
}
