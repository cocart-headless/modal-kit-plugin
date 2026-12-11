<?php
/**
 * The Pause all route.
 *
 * @package ModalKit
 */

namespace ModalKit\Rest;

use ModalKit\Dashboard\Page;
use ModalKit\Pause as PauseState;
use WP_REST_Request;
use WP_REST_Response;
use WP_REST_Server;

defined( 'ABSPATH' ) || exit;

/**
 * GET /modal-kit/v1/pause (the state, for people who can see the Dashboard),
 * POST to pause { reason, resumeAt } and DELETE to resume (for people who
 * can pause). The Dashboard switch, Settings → Tools and the command
 * palette all use it.
 */
final class Pause {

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
			'/pause',
			array(
				array(
					'methods'             => WP_REST_Server::READABLE,
					'callback'            => static function () {
						return new WP_REST_Response( PauseState::data() );
					},
					'permission_callback' => static function () {
						return Page::can_view() || PauseState::can_pause();
					},
				),
				array(
					'methods'             => WP_REST_Server::CREATABLE,
					'callback'            => static function ( WP_REST_Request $request ) {
						$result = PauseState::pause( (string) $request['reason'], (int) $request['resumeAt'], get_current_user_id() );

						if ( is_wp_error( $result ) ) {
							return $result;
						}

						return new WP_REST_Response( PauseState::data() );
					},
					'permission_callback' => array( PauseState::class, 'can_pause' ),
					'args'                => array(
						'reason'   => array(
							'type'      => 'string',
							'maxLength' => PauseState::REASON_LENGTH,
							'default'   => '',
						),
						'resumeAt' => array(
							'description' => 'Unix time to resume at; 0 waits for someone to resume.',
							'type'        => 'integer',
							'minimum'     => 0,
							'default'     => 0,
						),
					),
				),
				array(
					'methods'             => WP_REST_Server::DELETABLE,
					'callback'            => static function () {
						PauseState::resume( get_current_user_id() );

						return new WP_REST_Response( PauseState::data() );
					},
					'permission_callback' => array( PauseState::class, 'can_pause' ),
				),
			)
		);
	}
}
