<?php
/**
 * Modal Kit's settings, for people who can change them.
 *
 * @package ModalKit
 */

namespace ModalKit\Rest;

use ModalKit\Admin\SettingsPage;
use ModalKit\Settings as SettingsState;
use WP_REST_Request;
use WP_REST_Response;
use WP_REST_Server;

defined( 'ABSPATH' ) || exit;

/**
 * GET and POST /modal-kit/v1/settings: the settings registered in Modal
 * Kit's group (add-ons' included), read and saved as WordPress's settings
 * route does, under the same names. Only for people who can change Modal
 * Kit's settings; the Settings page uses it for those who can't manage the
 * whole site, as WordPress's route is only for them. The uninstall switch
 * stays as it was unless the person can manage the site.
 */
final class Settings {

	/**
	 * REST namespace.
	 */
	const NAMESPACE = 'modal-kit/v1';

	/**
	 * Registers hooks.
	 *
	 * @return void
	 */
	public function register_hooks() {
		add_action( 'rest_api_init', array( $this, 'routes' ) );
	}

	/**
	 * Registers the route.
	 *
	 * @return void
	 */
	public function routes() {
		$args = array();

		foreach ( self::registered() as $name => $setting ) {
			// Validated and sanitised against its schema; null resets it.
			$args[ $name ] = array_merge(
				$setting['schema'],
				array( 'type' => array( $setting['schema']['type'] ?? 'string', 'null' ) )
			);
			unset( $args[ $name ]['default'] );
		}

		register_rest_route(
			self::NAMESPACE,
			'/settings',
			array(
				array(
					'methods'             => WP_REST_Server::READABLE,
					'callback'            => array( __CLASS__, 'get' ),
					'permission_callback' => array( SettingsPage::class, 'can_manage' ),
				),
				array(
					'methods'             => WP_REST_Server::EDITABLE,
					'callback'            => array( __CLASS__, 'update' ),
					'permission_callback' => array( SettingsPage::class, 'can_manage' ),
					'args'                => $args,
				),
			)
		);
	}

	/**
	 * The settings in Modal Kit's group that are shown in REST: name =>
	 * { option, schema }.
	 *
	 * @return array<string, array{option: string, schema: array<string, mixed>}>
	 */
	public static function registered() {
		$settings = array();

		foreach ( get_registered_settings() as $option => $args ) {
			if ( SettingsState::GROUP !== ( $args['group'] ?? '' ) || empty( $args['show_in_rest'] ) ) {
				continue;
			}

			$rest   = is_array( $args['show_in_rest'] ) ? $args['show_in_rest'] : array();
			$name   = isset( $rest['name'] ) ? (string) $rest['name'] : (string) $option;
			$schema = array_merge(
				array(
					'type'        => $args['type'] ?? 'string',
					'description' => $args['description'] ?? '',
					'default'     => $args['default'] ?? null,
				),
				isset( $rest['schema'] ) && is_array( $rest['schema'] ) ? $rest['schema'] : array()
			);

			$settings[ $name ] = array(
				'option' => (string) $option,
				'schema' => $schema,
			);
		}

		return $settings;
	}

	/**
	 * Every setting's value.
	 *
	 * @return WP_REST_Response
	 */
	public static function get() {
		$values = array();

		foreach ( self::registered() as $name => $setting ) {
			$value = get_option( $setting['option'], $setting['schema']['default'] );

			$values[ $name ] = is_wp_error( rest_validate_value_from_schema( $value, $setting['schema'], $name ) )
				? null
				: rest_sanitize_value_from_schema( $value, $setting['schema'], $name );
		}

		return new WP_REST_Response( (object) $values );
	}

	/**
	 * Saves the settings sent, then answers with every value.
	 *
	 * @param WP_REST_Request $request Request.
	 * @return WP_REST_Response
	 */
	public static function update( WP_REST_Request $request ) {
		$params = $request->get_params();

		foreach ( self::registered() as $name => $setting ) {
			if ( ! array_key_exists( $name, $params ) ) {
				continue;
			}

			$value = $request[ $name ];

			if ( null === $value ) {
				delete_option( $setting['option'] );
				continue;
			}

			if ( SettingsState::PREFIX . 'tools' === $setting['option'] && is_array( $value ) && ! current_user_can( 'manage_options' ) ) {
				$value['deleteOnUninstall'] = (bool) SettingsState::value( 'tools', 'deleteOnUninstall' );
			}

			update_option( $setting['option'], $value );
		}

		return self::get();
	}
}
