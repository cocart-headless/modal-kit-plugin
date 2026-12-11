<?php
/**
 * Usage counts from the browser.
 *
 * @package ModalKit
 */

namespace ModalKit\Rest;

use ModalKit\PostType;
use ModalKit\Usage;
use WP_Error;
use WP_Post;
use WP_REST_Request;
use WP_REST_Response;
use WP_REST_Server;

defined( 'ABSPATH' ) || exit;

/**
 * POST /modal-kit/v1/events: adds the browser's counts to the day's totals.
 * Public, so it takes only published modals, at most 50 events a request,
 * nothing from known bots, and a limited number of requests from one
 * address. The address only names a short-lived limit; it is never stored
 * with the counts.
 */
final class Events {

	/**
	 * REST namespace.
	 */
	const NAMESPACE = 'modal-kit/v1';

	/**
	 * Most events in one request.
	 */
	const MAX_EVENTS = 50;

	/**
	 * Most of one event for one modal and device in one request: a page
	 * view can't arm or show a modal more often than this.
	 */
	const MAX_EACH = 10;

	/**
	 * Requests one address may send in WINDOW seconds.
	 */
	const RATE_LIMIT = 60;

	/**
	 * Rate-limit window, in seconds.
	 */
	const WINDOW = 600;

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
			'/events',
			array(
				'methods'             => WP_REST_Server::CREATABLE,
				// Public: anonymous counts from the browser, rate limited.
				'permission_callback' => '__return_true',
				'callback'            => array( $this, 'events' ),
				'args'                => array(
					'events' => array(
						'type'     => 'array',
						'required' => true,
						'maxItems' => self::MAX_EVENTS,
						'items'    => array(
							'type'       => 'object',
							'required'   => array( 'type', 'modal', 'device' ),
							'properties' => array(
								'type'   => array(
									'type' => 'string',
									'enum' => array_keys( Usage::COLUMNS ),
								),
								'modal'  => array(
									'type'    => 'integer',
									'minimum' => 1,
								),
								'device' => array(
									'type' => 'string',
									'enum' => Usage::DEVICES,
								),
							),
						),
					),
				),
			)
		);
	}

	/**
	 * Adds the events to today's totals.
	 *
	 * @param WP_REST_Request $request Request.
	 * @return WP_REST_Response|WP_Error
	 */
	public function events( WP_REST_Request $request ) {
		if ( ! Usage::sends() ) {
			return new WP_Error( 'modal_kit_usage_off', __( 'Usage counts are switched off on this site.', 'modal-kit' ), array( 'status' => 403 ) );
		}

		if ( self::is_bot( $request->get_header( 'user-agent' ) ?? '' ) ) {
			return new WP_REST_Response( array( 'counted' => 0 ), 200 );
		}

		if ( ! self::take( self::address() ) ) {
			return new WP_Error( 'modal_kit_usage_slow', __( 'Too many requests. Try again later.', 'modal-kit' ), array( 'status' => 429 ) );
		}

		$rows    = self::rows( (array) $request['events'] );
		$counted = 0;

		foreach ( $rows as $counts ) {
			$counted += array_sum( $counts );
		}

		if ( $rows && ! Usage::record( $rows ) ) {
			$counted = 0;
		}

		return new WP_REST_Response( array( 'counted' => $counted ), 200 );
	}

	/**
	 * Groups events into rows by modal and device, leaving out modals that
	 * aren't published and anything over the per-request limit.
	 *
	 * @param array<int, mixed> $events Events.
	 * @return array<string, array<string, int>> Counts by "modal_id:device", then by column.
	 */
	public static function rows( $events ) {
		$rows = array();

		foreach ( $events as $event ) {
			$event  = is_array( $event ) ? $event : array();
			$type   = (string) ( $event['type'] ?? '' );
			$modal  = (int) ( $event['modal'] ?? 0 );
			$device = (string) ( $event['device'] ?? '' );

			if ( ! isset( Usage::COLUMNS[ $type ] ) || ! in_array( $device, Usage::DEVICES, true ) || ! self::countable( $modal ) ) {
				continue;
			}

			$key    = $modal . ':' . $device;
			$column = Usage::COLUMNS[ $type ];

			$rows[ $key ][ $column ] = min( self::MAX_EACH, ( $rows[ $key ][ $column ] ?? 0 ) + 1 );
		}

		return $rows;
	}

	/**
	 * Whether an id is a published modal.
	 *
	 * @param int $modal_id Modal.
	 * @return bool
	 */
	private static function countable( $modal_id ) {
		static $seen = array();

		if ( ! isset( $seen[ $modal_id ] ) ) {
			$post              = $modal_id > 0 ? get_post( $modal_id ) : null;
			$seen[ $modal_id ] = $post instanceof WP_Post && PostType::NAME === $post->post_type && 'publish' === $post->post_status;
		}

		return $seen[ $modal_id ];
	}

	/**
	 * Whether a user agent is a known bot, crawler or link preview.
	 *
	 * @param string $agent User agent.
	 * @return bool
	 */
	public static function is_bot( $agent ) {
		$bot = '' === trim( $agent ) || (bool) preg_match( '/(?<!cu)bot\b|bot\/|crawl|spider|slurp|mediapartners|facebookexternalhit|embedly|preview|lighthouse|pagespeed|pingdom|uptime|monitor|curl\/|wget\/|python-requests|go-http-client|okhttp|java\//i', $agent );

		/**
		 * Filters whether a request's user agent is left out of usage counts.
		 *
		 * @param bool   $bot   Whether it is a bot.
		 * @param string $agent User agent.
		 */
		return (bool) apply_filters( 'modal_kit_usage_is_bot', $bot, $agent );
	}

	/**
	 * The visitor's address, used only to name the rate limit.
	 *
	 * @return string
	 */
	public static function address() {
		$address = isset( $_SERVER['REMOTE_ADDR'] ) ? sanitize_text_field( wp_unslash( $_SERVER['REMOTE_ADDR'] ) ) : '';

		/**
		 * Filters the visitor's address for the usage rate limit, for sites
		 * behind a proxy.
		 *
		 * @param string $address Address.
		 */
		return (string) apply_filters( 'modal_kit_usage_address', $address );
	}

	/**
	 * Takes one request from an address's allowance.
	 *
	 * @param string $address Address.
	 * @return bool Whether the request may go ahead.
	 */
	public static function take( $address ) {
		/**
		 * Filters how many usage requests one address may send in ten minutes.
		 *
		 * @param int $limit Limit.
		 */
		$limit = (int) apply_filters( 'modal_kit_usage_rate_limit', self::RATE_LIMIT );

		// Hashed, so the address itself isn't kept even for ten minutes.
		$key   = 'modal_kit_usage_' . substr( wp_hash( $address ), 0, 20 );
		$state = get_transient( $key );
		$now   = time();

		if ( ! is_array( $state ) || (int) ( $state['until'] ?? 0 ) <= $now ) {
			$state = array(
				'count' => 0,
				'until' => $now + self::WINDOW,
			);
		}

		if ( (int) $state['count'] >= $limit ) {
			return false;
		}

		++$state['count'];
		set_transient( $key, $state, max( 1, (int) $state['until'] - $now ) );

		return true;
	}
}
