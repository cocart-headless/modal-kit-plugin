<?php
/**
 * The Dashboard's REST routes.
 *
 * @package ModalKit
 */

namespace ModalKit\Rest;

use ModalKit\Dashboard\Data;
use ModalKit\Dashboard\Layout;
use ModalKit\Dashboard\Page;
use ModalKit\Health\Overlaps;
use ModalKit\Meta;
use ModalKit\Milestones;
use ModalKit\PostType;
use ModalKit\Render;
use WP_Error;
use WP_Post;
use WP_REST_Request;
use WP_REST_Response;
use WP_REST_Server;

defined( 'ABSPATH' ) || exit;

/**
 * GET /modal-kit/v1/dashboard/summary and /dashboard/modals (numbers for a
 * date range), GET and POST /dashboard/layout (the current user's own
 * layout). For people who can view the Dashboard.
 */
final class Dashboard {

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
	 * The date range arguments.
	 *
	 * @return array<string, array<string, mixed>>
	 */
	private static function range_args() {
		$day = array(
			'type'    => 'string',
			'pattern' => '^\d{4}-\d{2}-\d{2}$',
		);

		return array(
			'range' => array(
				'type'    => 'string',
				'enum'    => array_merge( array_keys( Data::RANGES ), array( 'custom' ) ),
				'default' => '30d',
			),
			'from'  => $day,
			'to'    => $day,
		);
	}

	/**
	 * Registers the routes.
	 *
	 * @return void
	 */
	public function routes() {
		register_rest_route(
			self::NAMESPACE,
			'/dashboard/summary',
			array(
				'methods'             => WP_REST_Server::READABLE,
				'callback'            => static function ( WP_REST_Request $request ) {
					return new WP_REST_Response( Data::summary( (string) $request['range'], (string) $request['from'], (string) $request['to'] ) );
				},
				'permission_callback' => array( Page::class, 'can_view' ),
				'args'                => self::range_args(),
			)
		);

		register_rest_route(
			self::NAMESPACE,
			'/dashboard/modals',
			array(
				'methods'             => WP_REST_Server::READABLE,
				'callback'            => static function ( WP_REST_Request $request ) {
					return new WP_REST_Response( Data::modals( (string) $request['range'], (string) $request['from'], (string) $request['to'] ) );
				},
				'permission_callback' => array( Page::class, 'can_view' ),
				'args'                => self::range_args(),
			)
		);

		register_rest_route(
			self::NAMESPACE,
			'/dashboard/devices',
			array(
				'methods'             => WP_REST_Server::READABLE,
				'callback'            => static function ( WP_REST_Request $request ) {
					return new WP_REST_Response( Data::devices( (string) $request['range'], (string) $request['from'], (string) $request['to'] ) );
				},
				'permission_callback' => array( Page::class, 'can_view' ),
				'args'                => self::range_args(),
			)
		);

		register_rest_route(
			self::NAMESPACE,
			'/dashboard/schedule',
			array(
				'methods'             => WP_REST_Server::READABLE,
				'callback'            => static function ( WP_REST_Request $request ) {
					return new WP_REST_Response( Overlaps::schedule( (int) $request['days'] ) );
				},
				'permission_callback' => array( Page::class, 'can_view' ),
				'args'                => array(
					'days' => array(
						'type'    => 'integer',
						'minimum' => 7,
						'maximum' => 90,
						'default' => 30,
					),
				),
			)
		);

		register_rest_route(
			self::NAMESPACE,
			'/dashboard/modals/(?P<id>\d+)',
			array(
				'methods'             => WP_REST_Server::CREATABLE,
				'callback'            => array( __CLASS__, 'change_modal' ),
				'permission_callback' => static function ( WP_REST_Request $request ) {
					return Page::can_view() && current_user_can( 'edit_post', (int) $request['id'] );
				},
				'args'                => array(
					'id'              => array(
						'type'     => 'integer',
						'required' => true,
					),
					'allowConcurrent' => array( 'type' => 'boolean' ),
					'mobileLayout'    => array(
						'type' => 'string',
						'enum' => array( 'auto', 'same', 'sheet', 'full', 'centered' ),
					),
				),
			)
		);

		register_rest_route(
			self::NAMESPACE,
			'/dashboard/layout',
			array(
				array(
					'methods'             => WP_REST_Server::READABLE,
					'callback'            => static function () {
						return new WP_REST_Response( (object) Layout::get( get_current_user_id() ) );
					},
					'permission_callback' => array( Page::class, 'can_view' ),
				),
				array(
					'methods'             => WP_REST_Server::CREATABLE,
					'callback'            => static function ( WP_REST_Request $request ) {
						return new WP_REST_Response( (object) Layout::save( get_current_user_id(), (array) $request['layout'] ) );
					},
					'permission_callback' => array( Page::class, 'can_view' ),
					'args'                => array(
						'layout' => array_merge( Layout::schema(), array( 'required' => true ) ),
					),
				),
				array(
					// Settings → Dashboard → Reset my Dashboard panels. A hidden
					// checklist stays hidden.
					'methods'             => WP_REST_Server::DELETABLE,
					'callback'            => static function () {
						$user    = get_current_user_id();
						$current = Layout::get( $user );
						$layout  = empty( $current['hideChecklist'] ) ? array() : array( 'hideChecklist' => true );

						return new WP_REST_Response( (object) Layout::save( $user, $layout ) );
					},
					'permission_callback' => array( Page::class, 'can_view' ),
				),
			)
		);

		register_rest_route(
			self::NAMESPACE,
			'/dashboard/milestones/(?P<id>[a-z0-9_-]+)',
			array(
				'methods'             => WP_REST_Server::DELETABLE,
				'callback'            => static function ( WP_REST_Request $request ) {
					Milestones::dismiss( get_current_user_id(), (string) $request['id'] );

					return new WP_REST_Response( array( 'dismissed' => true ) );
				},
				'permission_callback' => array( Page::class, 'can_view' ),
			)
		);
	}

	/**
	 * The Dashboard's one-click changes to a modal: let it show alongside
	 * other modals (Coming up), or use another layout on phones (Where
	 * they're seen). Answers with the values before and after, so the
	 * change can be undone by sending the old ones.
	 *
	 * @param WP_REST_Request $request Request.
	 * @return WP_REST_Response|WP_Error
	 */
	public static function change_modal( WP_REST_Request $request ) {
		$id   = (int) $request['id'];
		$post = get_post( $id );

		if ( ! $post || PostType::NAME !== $post->post_type ) {
			return new WP_Error( 'rest_post_invalid_id', __( 'That modal doesn’t exist.', 'modal-kit' ), array( 'status' => 404 ) );
		}

		$block    = Render::find_modal_block( parse_blocks( $post->post_content ) );
		$previous = array(
			'allowConcurrent' => (bool) Meta::get( $id, 'allow_concurrent' ),
			'mobileLayout'    => (string) ( $block['attrs']['mobileLayout'] ?? 'auto' ),
		);

		if ( null !== $request['allowConcurrent'] ) {
			if ( $request['allowConcurrent'] ) {
				update_post_meta( $id, Meta::PREFIX . 'allow_concurrent', true );
			} else {
				delete_post_meta( $id, Meta::PREFIX . 'allow_concurrent' );
			}
		}

		if ( null !== $request['mobileLayout'] && $request['mobileLayout'] !== $previous['mobileLayout'] ) {
			$changed = self::set_mobile_layout( $post, (string) $request['mobileLayout'] );

			if ( is_wp_error( $changed ) ) {
				return $changed;
			}
		}

		$block = Render::find_modal_block( parse_blocks( (string) get_post_field( 'post_content', $id ) ) );

		return new WP_REST_Response(
			array(
				'id'              => $id,
				'allowConcurrent' => (bool) Meta::get( $id, 'allow_concurrent' ),
				'mobileLayout'    => (string) ( $block['attrs']['mobileLayout'] ?? 'auto' ),
				'previous'        => $previous,
			)
		);
	}

	/**
	 * Sets the Modal block's layout on phones, leaving the rest of the
	 * content as it is.
	 *
	 * @param WP_Post $post   Modal.
	 * @param string  $layout auto | same | sheet | full | centered.
	 * @return true|WP_Error
	 */
	private static function set_mobile_layout( WP_Post $post, $layout ) {
		$blocks = parse_blocks( $post->post_content );
		$found  = false;

		$walk = static function ( array $items ) use ( &$walk, &$found, $layout ) {
			foreach ( $items as $index => $block ) {
				if ( $found ) {
					break;
				}

				if ( 'modal-kit/modal' === ( $block['blockName'] ?? '' ) ) {
					if ( 'auto' === $layout ) {
						unset( $items[ $index ]['attrs']['mobileLayout'] );
					} else {
						$items[ $index ]['attrs']['mobileLayout'] = $layout;
					}
					$found = true;
					break;
				}

				if ( ! empty( $block['innerBlocks'] ) ) {
					$items[ $index ]['innerBlocks'] = $walk( $block['innerBlocks'] );
				}
			}

			return $items;
		};

		$blocks = $walk( $blocks );

		if ( ! $found ) {
			return new WP_Error( 'modal_kit_no_modal_block', __( 'This modal has no Modal block to change.', 'modal-kit' ), array( 'status' => 400 ) );
		}

		$result = wp_update_post(
			wp_slash(
				array(
					'ID'           => $post->ID,
					'post_content' => serialize_blocks( $blocks ),
				)
			),
			true
		);

		return is_wp_error( $result ) ? $result : true;
	}
}
