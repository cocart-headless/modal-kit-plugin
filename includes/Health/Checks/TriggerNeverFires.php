<?php
/**
 * Check: a modal whose trigger never fires.
 *
 * @package ModalKit
 */

namespace ModalKit\Health\Checks;

use DateTimeImmutable;
use ModalKit\Admin\ModalList;
use ModalKit\Health\Check;
use ModalKit\Meta;
use ModalKit\Usage;
use WP_Error;

defined( 'ABSPATH' ) || exit;

/**
 * A live modal that was ready to open on at least 50 page views over the
 * last 14 days (its automatic trigger was waiting) and opened on none. Only
 * days since its triggers last changed count. The fix opens it 5 seconds
 * after the page loads instead; Undo puts its triggers back.
 */
final class TriggerNeverFires implements Check {

	/**
	 * Check id.
	 */
	const ID = 'trigger-never-fires';

	/**
	 * Days looked at.
	 */
	const DAYS = 14;

	/**
	 * Page views with the trigger waiting before it counts.
	 */
	const MIN_ARMED = 50;

	/**
	 * Post meta: the day (Y-m-d) the modal's triggers last changed.
	 */
	const SINCE_META = '_modal_kit_triggers_since';

	/**
	 * {@inheritDoc}
	 */
	public function id() {
		return self::ID;
	}

	/**
	 * {@inheritDoc}
	 */
	public function label() {
		return __( 'Trigger never fires', 'modal-kit' );
	}

	/**
	 * {@inheritDoc}
	 */
	public function interval() {
		return 'hourly';
	}

	/**
	 * Notes the day a modal's triggers change, so older counts don't count
	 * against the new trigger.
	 *
	 * @param int    $meta_id  Meta ID.
	 * @param int    $post_id  Post ID.
	 * @param string $meta_key Meta key.
	 * @return void
	 */
	public static function triggers_changed( $meta_id, $post_id, $meta_key ) {
		if ( Meta::PREFIX . 'triggers' === $meta_key ) {
			update_post_meta( (int) $post_id, self::SINCE_META, Usage::today() );
		}
	}

	/**
	 * {@inheritDoc}
	 */
	public function run() {
		global $wpdb;

		if ( ! Usage::counting() ) {
			return array();
		}

		$zone  = wp_timezone();
		$today = new DateTimeImmutable( 'today', $zone );
		$first = $today->modify( '-' . ( self::DAYS - 1 ) . ' days' )->format( 'Y-m-d' );
		$ids   = array();

		foreach ( ModalList::ids_for_view( 'active' ) as $id ) {
			if ( Meta::get( $id, 'triggers' ) ) {
				$ids[] = (int) $id;
			}
		}

		if ( ! $ids ) {
			return array();
		}

		// phpcs:ignore WordPress.DB.DirectDatabaseQuery -- The plugin's own table; counts change on every request.
		$rows = $wpdb->get_results(
			$wpdb->prepare(
				'SELECT modal_id, day, SUM(armed) AS armed, SUM(shown) AS shown FROM %i WHERE day BETWEEN %s AND %s GROUP BY modal_id, day',
				Usage::table(),
				$first,
				$today->format( 'Y-m-d' )
			),
			ARRAY_A
		);

		$days = array();

		foreach ( (array) $rows as $row ) {
			$days[ (int) $row['modal_id'] ][ (string) $row['day'] ] = array( (int) $row['armed'], (int) $row['shown'] );
		}

		$problems = array();

		foreach ( $ids as $id ) {
			$from  = max( $first, self::counts_from( $id ) );
			$armed = 0;
			$shown = 0;

			foreach ( $days[ $id ] ?? array() as $day => $counts ) {
				if ( $day >= $from ) {
					$armed += $counts[0];
					$shown += $counts[1];
				}
			}

			if ( $armed < self::MIN_ARMED || $shown > 0 ) {
				continue;
			}

			$post   = get_post( $id );
			$labels = $post ? ModalList::trigger_labels( $post ) : array();

			$problems[] = array(
				'key'      => (string) $id,
				'modal'    => $id,
				'severity' => 'error',
				'data'     => array(
					'armed'   => $armed,
					'days'    => (int) $today->diff( new DateTimeImmutable( $from, $zone ) )->days + 1,
					'trigger' => $labels ? $labels[0] : '',
				),
			);
		}

		return $problems;
	}

	/**
	 * The first day that counts for a modal: when its triggers last changed
	 * or it was published, whichever is later.
	 *
	 * @param int $id Modal ID.
	 * @return string Y-m-d.
	 */
	private static function counts_from( $id ) {
		$since     = (string) get_post_meta( $id, self::SINCE_META, true );
		$published = (string) get_post_field( 'post_date', $id );
		$start     = strtotime( (string) Meta::get( $id, 'rules' )['schedule']['start'] );
		$from      = array( '' );

		if ( preg_match( '/^\d{4}-\d{2}-\d{2}$/', $since ) ) {
			$from[] = $since;
		}

		if ( $published ) {
			$from[] = substr( $published, 0, 10 );
		}

		if ( $start ) {
			$from[] = wp_date( 'Y-m-d', $start );
		}

		return max( $from );
	}

	/**
	 * What Needs a look shows for a problem.
	 *
	 * @param array<string, mixed> $problem Problem, as run() found it.
	 * @return array<string, mixed>
	 */
	public function present( array $problem ) {
		$title = html_entity_decode( get_the_title( (int) $problem['modal'] ), ENT_QUOTES, 'UTF-8' );
		$data  = $problem['data'];

		return array(
			/* translators: %s: modal title. */
			'title'   => sprintf( __( '%s never opens', 'modal-kit' ), $title ),
			'text'    => '' !== (string) $data['trigger']
				? sprintf(
					/* translators: 1: trigger, e.g. "Scroll 50%", 2: number of page views, 3: number of days. */
					_n(
						'Its trigger (%1$s) was waiting on %2$s page views in the last %3$d day, and it opened on none of them.',
						'Its trigger (%1$s) was waiting on %2$s page views in the last %3$d days, and it opened on none of them.',
						(int) $data['days'],
						'modal-kit'
					),
					$data['trigger'],
					number_format_i18n( (int) $data['armed'] ),
					(int) $data['days']
				)
				: sprintf(
					/* translators: 1: number of page views, 2: number of days. */
					_n(
						'It was waiting to open on %1$s page views in the last %2$d day, and it opened on none of them.',
						'It was waiting to open on %1$s page views in the last %2$d days, and it opened on none of them.',
						(int) $data['days'],
						'modal-kit'
					),
					number_format_i18n( (int) $data['armed'] ),
					(int) $data['days']
				),
			'actions' => array(
				array(
					'type'  => 'fix',
					'label' => __( 'Open after 5 seconds instead', 'modal-kit' ),
				),
				array(
					'type'  => 'link',
					'label' => __( 'Edit triggers', 'modal-kit' ),
					'url'   => (string) get_edit_post_link( (int) $problem['modal'], 'raw' ),
				),
			),
		);
	}

	/**
	 * Fixes a problem.
	 *
	 * @param array<string, mixed> $problem Problem, as run() found it.
	 * @return array<string, mixed>|WP_Error What undo() needs, or why it couldn't be fixed.
	 */
	public function fix( array $problem ) {
		$id  = (int) $problem['modal'];
		$key = Meta::PREFIX . 'triggers';

		if ( ! get_post( $id ) ) {
			return new WP_Error( 'modal_kit_health_gone', __( 'That modal no longer exists.', 'modal-kit' ), array( 'status' => 404 ) );
		}

		$undo = array(
			'had'      => metadata_exists( 'post', $id, $key ),
			'triggers' => get_post_meta( $id, $key, true ),
			'since'    => (string) get_post_meta( $id, self::SINCE_META, true ),
		);

		update_post_meta(
			$id,
			$key,
			array(
				array(
					'type'  => 'load',
					'delay' => 5,
				),
			)
		);

		return $undo;
	}

	/**
	 * Undoes a fix.
	 *
	 * @param array<string, mixed> $problem Problem, as run() found it.
	 * @param array<string, mixed> $undo    What fix() returned.
	 * @return true|WP_Error
	 */
	public function undo( array $problem, array $undo ) {
		$id  = (int) $problem['modal'];
		$key = Meta::PREFIX . 'triggers';

		if ( ! get_post( $id ) ) {
			return new WP_Error( 'modal_kit_health_gone', __( 'That modal no longer exists.', 'modal-kit' ), array( 'status' => 404 ) );
		}

		if ( empty( $undo['had'] ) ) {
			delete_post_meta( $id, $key );
		} else {
			update_post_meta( $id, $key, $undo['triggers'] );
		}

		// The old triggers count from when they were set, as before the fix.
		if ( '' === (string) ( $undo['since'] ?? '' ) ) {
			delete_post_meta( $id, self::SINCE_META );
		} else {
			update_post_meta( $id, self::SINCE_META, (string) $undo['since'] );
		}

		return true;
	}

	/**
	 * The words for a fixed problem, e.g. "Welcome offer now opens 5 seconds after the page loads."
	 *
	 * @param array<string, mixed> $problem Problem, as run() found it.
	 * @return string
	 */
	public function fixed_text( array $problem ) {
		return sprintf(
			/* translators: %s: modal title. */
			__( '%s now opens 5 seconds after the page loads.', 'modal-kit' ),
			html_entity_decode( get_the_title( (int) $problem['modal'] ), ENT_QUOTES, 'UTF-8' )
		);
	}
}
