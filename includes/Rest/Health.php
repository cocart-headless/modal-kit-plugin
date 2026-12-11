<?php
/**
 * The problem checks' REST routes.
 *
 * @package ModalKit
 */

namespace ModalKit\Rest;

use ModalKit\Dashboard\Page;
use ModalKit\Health\Checks\ThemeClash;
use ModalKit\Health\Runner;
use ModalKit\PostType;
use WP_Error;
use WP_REST_Request;
use WP_REST_Response;
use WP_REST_Server;

defined( 'ABSPATH' ) || exit;

/**
 * GET /modal-kit/v1/health (what the checks found), POST /health/check
 * (Check now), POST /health/{id}/fix, /undo and /ignore, and POST
 * /health/report (what the browser found about a modal's buttons).
 */
final class Health {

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
	 * Wraps a result in a response.
	 *
	 * @param array<string, mixed>|WP_Error $result Result.
	 * @return WP_REST_Response|WP_Error
	 */
	private static function respond( $result ) {
		return is_wp_error( $result ) ? $result : new WP_REST_Response( $result );
	}

	/**
	 * Registers the routes.
	 *
	 * @return void
	 */
	public function routes() {
		register_rest_route(
			self::NAMESPACE,
			'/health',
			array(
				'methods'             => WP_REST_Server::READABLE,
				'callback'            => static function () {
					return new WP_REST_Response( Runner::for_dashboard() );
				},
				'permission_callback' => array( Page::class, 'can_view' ),
			)
		);

		register_rest_route(
			self::NAMESPACE,
			'/health/check',
			array(
				'methods'             => WP_REST_Server::CREATABLE,
				'callback'            => static function () {
					Runner::run( true );

					return new WP_REST_Response( Runner::for_dashboard() );
				},
				'permission_callback' => array( Page::class, 'can_view' ),
			)
		);

		$id = array(
			'id' => array(
				'type'     => 'string',
				'pattern'  => '^[a-z0-9][a-z0-9-]{0,63}:[A-Za-z0-9_-]{1,128}$',
				'required' => true,
			),
		);

		foreach ( array( 'fix', 'undo', 'ignore' ) as $action ) {
			register_rest_route(
				self::NAMESPACE,
				'/health/(?P<id>[a-z0-9-]+:[A-Za-z0-9_-]+)/' . $action,
				array(
					'methods'             => WP_REST_Server::CREATABLE,
					'callback'            => static function ( WP_REST_Request $request ) use ( $action ) {
						return self::respond( call_user_func( array( Runner::class, $action ), (string) $request['id'] ) );
					},
					// Runner checks the modal itself (edit_post).
					'permission_callback' => array( Page::class, 'can_view' ),
					'args'                => $id,
				)
			);
		}

		register_rest_route(
			self::NAMESPACE,
			'/health/report',
			array(
				'methods'             => WP_REST_Server::CREATABLE,
				'callback'            => array( __CLASS__, 'report' ),
				'permission_callback' => static function ( WP_REST_Request $request ) {
					return Page::can_view() && current_user_can( 'edit_post', (int) $request['modal'] );
				},
				'args'                => array(
					'modal' => array(
						'type'     => 'integer',
						'minimum'  => 1,
						'required' => true,
					),
					'clash' => array(
						'type'     => 'boolean',
						'required' => true,
					),
				),
			)
		);
	}

	/**
	 * Saves what the browser found about a modal's buttons.
	 *
	 * @param WP_REST_Request $request Request.
	 * @return WP_REST_Response|WP_Error
	 */
	public static function report( WP_REST_Request $request ) {
		$id   = (int) $request['modal'];
		$post = get_post( $id );

		if ( ! $post || PostType::NAME !== $post->post_type ) {
			return new WP_Error( 'rest_post_invalid_id', __( 'That modal doesn’t exist.', 'modal-kit' ), array( 'status' => 404 ) );
		}

		ThemeClash::report( $id, (bool) $request['clash'] );

		return new WP_REST_Response( array( 'saved' => true ) );
	}
}
