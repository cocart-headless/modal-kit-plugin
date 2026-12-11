<?php
/**
 * The Settings → Access route.
 *
 * @package ModalKit
 */

namespace ModalKit\Rest;

use ModalKit\Access as Capabilities;
use ModalKit\Admin\SettingsPage;
use WP_REST_Request;
use WP_REST_Response;
use WP_REST_Server;

defined( 'ABSPATH' ) || exit;

/**
 * GET /modal-kit/v1/access lists the roles and what each may do; POST
 * { roles: { role: [capabilities] } } saves them. For people who can change
 * Modal Kit's settings.
 */
final class Access {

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
		register_rest_route(
			self::NAMESPACE,
			'/access',
			array(
				array(
					'methods'             => WP_REST_Server::READABLE,
					'callback'            => array( __CLASS__, 'state' ),
					'permission_callback' => array( SettingsPage::class, 'can_manage' ),
				),
				array(
					'methods'             => WP_REST_Server::CREATABLE,
					'callback'            => static function ( WP_REST_Request $request ) {
						$result = Capabilities::save( (array) $request['roles'], get_current_user_id() );

						return is_wp_error( $result ) ? $result : self::state();
					},
					'permission_callback' => array( SettingsPage::class, 'can_manage' ),
					'args'                => array(
						'roles' => array(
							'description'          => 'Role name => the Modal Kit capabilities it should have.',
							'type'                 => 'object',
							'required'             => true,
							'additionalProperties' => array(
								'type'  => 'array',
								'items' => array(
									'type' => 'string',
									'enum' => Capabilities::all(),
								),
							),
						),
					),
				),
			)
		);
	}

	/**
	 * The roles and what each may do.
	 *
	 * @return WP_REST_Response
	 */
	public static function state() {
		return new WP_REST_Response(
			array(
				'roles'    => Capabilities::screen(),
				'enforced' => Capabilities::enforced(),
			)
		);
	}
}
