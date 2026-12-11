<?php
/**
 * Milestones: a short notice on the Dashboard when the site reaches one.
 *
 * @package ModalKit
 */

namespace ModalKit;

use WP_Post;

defined( 'ABSPATH' ) || exit;

/**
 * Each milestone is reached once per site and shown once per person: the
 * newest one they haven't dismissed, for a month after it happened. A site
 * that had already passed one (a modal was live before this one) gets no
 * notice for it.
 * Add-ons add their own with reach() and the `modal_kit_milestone` filter.
 */
final class Milestones {

	/**
	 * Option: milestone id => { at, modal }. `at` is 0 for one passed before
	 * it could be celebrated.
	 */
	const OPTION = 'modal_kit_milestones_reached';

	/**
	 * User meta: milestone id => when this person dismissed it.
	 */
	const USER_META = 'modal_kit_milestones';

	/**
	 * Times shown that make the views milestone.
	 */
	const VIEWS = 1000;

	/**
	 * How long a milestone stays news.
	 */
	const FRESH = 30 * DAY_IN_SECONDS;

	/**
	 * Registers hooks.
	 *
	 * @return void
	 */
	public function register_hooks() {
		add_action( 'transition_post_status', array( __CLASS__, 'on_status' ), 10, 3 );
		add_action( 'init', array( __CLASS__, 'register_meta' ) );
	}

	/**
	 * The dismissals, for the current user only.
	 *
	 * @return void
	 */
	public static function register_meta() {
		register_meta(
			'user',
			self::USER_META,
			array(
				'type'              => 'object',
				'single'            => true,
				'default'           => array(),
				'show_in_rest'      => false,
				'sanitize_callback' => static function ( $value ) {
					$clean = array();

					foreach ( (array) $value as $id => $at ) {
						$clean[ sanitize_key( (string) $id ) ] = (int) $at;
					}

					return $clean;
				},
			)
		);
	}

	/**
	 * Milestones reached so far.
	 *
	 * @return array<string, array{at: int, modal: int}>
	 */
	public static function reached() {
		$value = get_option( self::OPTION, array() );

		return is_array( $value ) ? $value : array();
	}

	/**
	 * Records a milestone, once.
	 *
	 * @param string $id     Milestone id.
	 * @param int    $modal  Modal it's about (0 for none).
	 * @param bool   $silent Passed already: recorded without a notice.
	 * @return bool Whether it was new.
	 */
	public static function reach( $id, $modal = 0, $silent = false ) {
		$id      = sanitize_key( (string) $id );
		$reached = self::reached();

		if ( '' === $id || isset( $reached[ $id ] ) ) {
			return false;
		}

		$reached[ $id ] = array(
			'at'    => $silent ? 0 : time(),
			'modal' => (int) $modal,
		);

		update_option( self::OPTION, $reached, false );

		return true;
	}

	/**
	 * The first published modal. Another one published before means the
	 * site passed this milestone already.
	 *
	 * @param string  $new_status New status.
	 * @param string  $old_status Old status.
	 * @param WP_Post $post       Post.
	 * @return void
	 */
	public static function on_status( $new_status, $old_status, $post ) {
		if ( 'publish' !== $new_status || 'publish' === $old_status || ! $post instanceof WP_Post || PostType::NAME !== $post->post_type ) {
			return;
		}

		if ( isset( self::reached()['first-live'] ) ) {
			return;
		}

		$others = get_posts(
			array(
				'post_type'      => PostType::NAME,
				'post_status'    => 'publish',
				'posts_per_page' => 1,
				'fields'         => 'ids',
				'post__not_in'   => array( $post->ID ), // phpcs:ignore WordPressVIPMinimum.Performance.WPQueryParams.PostNotIn_post__not_in -- One small query, once per site.
				'no_found_rows'  => true,
			)
		);

		self::reach( 'first-live', $post->ID, (bool) $others );
	}

	/**
	 * Notes the first modal to reach 1,000 views.
	 *
	 * @return void
	 */
	public static function check_views() {
		global $wpdb;

		if ( isset( self::reached()['views'] ) ) {
			return;
		}

		$suppressed = $wpdb->suppress_errors( true );
		// phpcs:ignore WordPress.DB.DirectDatabaseQuery -- The plugin's own table; counts change on every request.
		$row = $wpdb->get_row(
			$wpdb->prepare(
				'SELECT modal_id, SUM(shown) AS shown FROM %i GROUP BY modal_id HAVING SUM(shown) >= %d ORDER BY shown DESC LIMIT 1',
				Usage::table(),
				self::VIEWS
			),
			ARRAY_A
		);
		$wpdb->suppress_errors( $suppressed );

		if ( is_array( $row ) && ! empty( $row['modal_id'] ) ) {
			self::reach( 'views', (int) $row['modal_id'] );
		}
	}

	/**
	 * The notice to show a person: the newest milestone from the last month
	 * they haven't dismissed, or null.
	 *
	 * @param int $user_id User ID.
	 * @return array<string, mixed>|null
	 */
	public static function current( $user_id ) {
		if ( ! Settings::value( 'dashboard_settings', 'milestones' ) ) {
			return null;
		}

		self::check_views();

		$dismissed = (array) get_user_meta( (int) $user_id, self::USER_META, true );
		$reached   = self::reached();
		$since     = time() - self::FRESH;

		uasort(
			$reached,
			static function ( $a, $b ) {
				return (int) ( $b['at'] ?? 0 ) <=> (int) ( $a['at'] ?? 0 );
			}
		);

		foreach ( $reached as $id => $entry ) {
			$at    = (int) ( $entry['at'] ?? 0 );
			$modal = (int) ( $entry['modal'] ?? 0 );

			if ( $at < $since || isset( $dismissed[ $id ] ) ) {
				continue;
			}

			// About a modal that's gone, or one this person can't open.
			if ( $modal && ( ! get_post( $modal ) || ! current_user_can( 'edit_post', $modal ) ) ) {
				continue;
			}

			$notice = self::present( (string) $id, $modal );

			if ( $notice ) {
				return $notice;
			}
		}

		return null;
	}

	/**
	 * What a milestone's notice says.
	 *
	 * @param string $id    Milestone id.
	 * @param int    $modal Modal it's about.
	 * @return array<string, mixed>|null
	 */
	private static function present( $id, $modal ) {
		$title  = $modal ? html_entity_decode( get_the_title( $modal ), ENT_QUOTES, 'UTF-8' ) : '';
		$notice = null;

		if ( 'first-live' === $id ) {
			$notice = array(
				'title'  => __( 'Your first modal is live', 'modal-kit' ),
				/* translators: %s: modal title. */
				'text'   => sprintf( __( '%s is published. Its numbers appear here once visitors see it.', 'modal-kit' ), $title ),
				'action' => array(
					'label' => __( 'View it on your site', 'modal-kit' ),
					'url'   => self::preview_url( $modal ),
				),
				'tone'   => 'live',
			);
		} elseif ( 'views' === $id ) {
			$totals = self::totals( $modal );

			$notice = array(
				/* translators: 1: modal title, 2: number of views, e.g. 1,000. */
				'title'  => sprintf( __( '%1$s passed %2$s views', 'modal-kit' ), $title, number_format_i18n( self::VIEWS ) ),
				'text'   => $totals['shown']
					/* translators: %s: percentage, e.g. 7.4%. */
					? sprintf( __( 'Visitors clicked one of its buttons %s of the times it showed.', 'modal-kit' ), number_format_i18n( 100 * $totals['clicks'] / $totals['shown'], 1 ) . '%' )
					: '',
				'action' => array(
					'label' => __( 'See this modal', 'modal-kit' ),
					'url'   => (string) get_edit_post_link( $modal, 'raw' ),
				),
				'tone'   => 'views',
			);
		}

		/**
		 * Filters a milestone's notice, so an add-on can describe its own.
		 *
		 * @param array<string, mixed>|null $notice { title, text, action: { label, url }, tone, pro }.
		 * @param string                    $id     Milestone id.
		 * @param int                       $modal  Modal it's about.
		 */
		$notice = apply_filters( 'modal_kit_milestone', $notice, $id, $modal );

		if ( ! is_array( $notice ) || empty( $notice['title'] ) ) {
			return null;
		}

		return array(
			'id'     => $id,
			'title'  => (string) $notice['title'],
			'text'   => (string) ( $notice['text'] ?? '' ),
			'action' => isset( $notice['action']['url'] ) && '' !== $notice['action']['url'] ? array(
				'label' => (string) $notice['action']['label'],
				'url'   => (string) $notice['action']['url'],
			) : null,
			'tone'   => (string) ( $notice['tone'] ?? 'live' ),
			'pro'    => ! empty( $notice['pro'] ),
		);
	}

	/**
	 * Where to see a modal on the site: the first page it's shown on, with
	 * ?modal=preview.
	 *
	 * @param int $id Modal ID.
	 * @return string
	 */
	private static function preview_url( $id ) {
		$rules = Meta::get( $id, 'rules' );
		$url   = home_url( '/' );

		if ( 'include' === $rules['showOn']['mode'] ) {
			foreach ( (array) $rules['showOn']['include'] as $entry ) {
				$entry = trim( (string) $entry );

				if ( preg_match( '/^post:(\d+)$/', $entry, $match ) && get_permalink( (int) $match[1] ) ) {
					$url = (string) get_permalink( (int) $match[1] );
					break;
				}

				if ( '' !== $entry && '/' === $entry[0] ) {
					$url = home_url( rtrim( $entry, '*' ) );
					break;
				}
			}
		}

		return add_query_arg( 'modal', 'preview', $url );
	}

	/**
	 * A modal's counts since counting began.
	 *
	 * @param int $modal Modal ID.
	 * @return array{shown: int, clicks: int}
	 */
	private static function totals( $modal ) {
		global $wpdb;

		// phpcs:ignore WordPress.DB.DirectDatabaseQuery -- The plugin's own table; counts change on every request.
		$row = $wpdb->get_row( $wpdb->prepare( 'SELECT SUM(shown) AS shown, SUM(clicks) AS clicks FROM %i WHERE modal_id = %d', Usage::table(), $modal ), ARRAY_A );

		return array(
			'shown'  => (int) ( $row['shown'] ?? 0 ),
			'clicks' => (int) ( $row['clicks'] ?? 0 ),
		);
	}

	/**
	 * Dismisses a milestone for a person.
	 *
	 * @param int    $user_id User ID.
	 * @param string $id      Milestone id.
	 * @return void
	 */
	public static function dismiss( $user_id, $id ) {
		$dismissed = (array) get_user_meta( (int) $user_id, self::USER_META, true );

		$dismissed[ sanitize_key( $id ) ] = time();

		update_user_meta( (int) $user_id, self::USER_META, $dismissed );
	}
}
