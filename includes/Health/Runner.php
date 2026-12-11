<?php
/**
 * Runs the problem checks and keeps what they found.
 *
 * @package ModalKit
 */

namespace ModalKit\Health;

use DateTimeImmutable;
use ModalKit\Admin\ModalList;
use ModalKit\Dashboard\Page;
use ModalKit\Meta;
use ModalKit\PostType;
use ModalKit\Preview;
use ModalKit\Settings;
use WP_Error;

defined( 'ABSPATH' ) || exit;

/**
 * The checks run every hour on WP-Cron (`modal_kit_health`, while Settings
 * → Dashboard → Problem checks says so) and on "Check now". What they find
 * is kept in the option `modal_kit_health`, with when it was found, along
 * with fixes that can be undone for a day and problems someone ignored.
 */
final class Runner {

	/**
	 * Option with the results.
	 */
	const OPTION = 'modal_kit_health';

	/**
	 * The hourly cron event.
	 */
	const HOOK = 'modal_kit_health';

	/**
	 * How long a fix can be undone.
	 */
	const UNDO_FOR = DAY_IN_SECONDS;

	/**
	 * How long fixes are remembered ("3 fixed this month").
	 */
	const KEEP_FIXED = 40 * DAY_IN_SECONDS;

	/**
	 * Registers hooks.
	 *
	 * @return void
	 */
	public function register_hooks() {
		add_action( 'init', array( __CLASS__, 'schedule' ) );
		add_action( self::HOOK, array( __CLASS__, 'run_scheduled' ) );
		add_action( 'update_option_' . Settings::PREFIX . 'health_settings', array( __CLASS__, 'reschedule' ) );
		add_action( 'add_option_' . Settings::PREFIX . 'health_settings', array( __CLASS__, 'reschedule' ) );
		add_action( 'added_post_meta', array( Checks\TriggerNeverFires::class, 'triggers_changed' ), 10, 3 );
		add_action( 'updated_post_meta', array( Checks\TriggerNeverFires::class, 'triggers_changed' ), 10, 3 );
	}

	/**
	 * Every check, by id: Modal Kit's and add-ons'.
	 *
	 * @return array<string, Check>
	 */
	public static function checks() {
		$checks = array(
			new Checks\TriggerNeverFires(),
			new Checks\Overlap(),
			new Checks\BrokenLink(),
			new Checks\ThemeClash(),
		);

		/**
		 * Filters the problem checks. Add an object implementing
		 * ModalKit\Health\Check to add one.
		 *
		 * @param Check[] $checks Checks.
		 */
		$checks = apply_filters( 'modal_kit_health_checks', $checks );
		$by_id  = array();

		foreach ( (array) $checks as $check ) {
			if ( $check instanceof Check && preg_match( '/^[a-z0-9][a-z0-9-]{0,63}$/', (string) $check->id() ) ) {
				$by_id[ $check->id() ] = $check;
			}
		}

		return $by_id;
	}

	/**
	 * The checks' names, for Settings → Dashboard → Problem checks.
	 *
	 * @return array<int, array{id: string, label: string}>
	 */
	public static function labels() {
		$labels = array();

		foreach ( self::checks() as $id => $check ) {
			$labels[] = array(
				'id'    => $id,
				'label' => (string) $check->label(),
			);
		}

		return $labels;
	}

	/**
	 * Whether a check is on (a check the settings don't list is).
	 *
	 * @param string $id Check id.
	 * @return bool
	 */
	public static function enabled( $id ) {
		$checks = (array) Settings::value( 'health_settings', 'checks' );

		return ! isset( $checks[ $id ] ) || (bool) $checks[ $id ];
	}

	/**
	 * Schedules the hourly run, or clears it when it's turned off.
	 *
	 * @return void
	 */
	public static function schedule() {
		$next = wp_next_scheduled( self::HOOK );

		if ( Settings::value( 'health_settings', 'hourly' ) ) {
			if ( ! $next ) {
				wp_schedule_event( time() + HOUR_IN_SECONDS, 'hourly', self::HOOK );
			}
		} elseif ( $next ) {
			wp_clear_scheduled_hook( self::HOOK );
		}
	}

	/**
	 * Follows a change to the settings.
	 *
	 * @return void
	 */
	public static function reschedule() {
		Settings::flush();
		self::schedule();
	}

	/**
	 * Clears the hourly run (deactivation).
	 *
	 * @return void
	 */
	public static function deactivate() {
		wp_clear_scheduled_hook( self::HOOK );
	}

	/**
	 * The hourly run.
	 *
	 * @return void
	 */
	public static function run_scheduled() {
		self::run( false );
	}

	/**
	 * What's stored, with every key present.
	 *
	 * @return array{checked: int, ran: array<string, int>, problems: array<int, array<string, mixed>>, fixed: array<string, array<string, mixed>>, ignored: array<string, int>}
	 */
	public static function stored() {
		$stored = get_option( self::OPTION, array() );
		$stored = is_array( $stored ) ? $stored : array();

		return array(
			'checked'  => (int) ( $stored['checked'] ?? 0 ),
			'ran'      => is_array( $stored['ran'] ?? null ) ? $stored['ran'] : array(),
			'problems' => is_array( $stored['problems'] ?? null ) ? array_values( $stored['problems'] ) : array(),
			'fixed'    => is_array( $stored['fixed'] ?? null ) ? $stored['fixed'] : array(),
			'ignored'  => is_array( $stored['ignored'] ?? null ) ? $stored['ignored'] : array(),
		);
	}

	/**
	 * Saves the results.
	 *
	 * @param array<string, mixed> $state Results.
	 * @return void
	 */
	private static function save( array $state ) {
		update_option( self::OPTION, $state, false );
	}

	/**
	 * Runs the checks that are on. Hourly ones always run; daily ones once a
	 * day, unless forced ("Check now"). A check that fails keeps what it
	 * found last time.
	 *
	 * @param bool $force Run every check now.
	 * @return array<string, mixed> The stored results.
	 */
	public static function run( $force = false ) {
		$state    = self::stored();
		$now      = time();
		$previous = array();
		$problems = array();

		foreach ( $state['problems'] as $problem ) {
			$previous[ (string) ( $problem['id'] ?? '' ) ] = $problem;
		}

		foreach ( self::checks() as $id => $check ) {
			if ( ! self::enabled( $id ) ) {
				continue;
			}

			$due = $force || 'daily' !== $check->interval() || $now - (int) ( $state['ran'][ $id ] ?? 0 ) >= DAY_IN_SECONDS - 5 * MINUTE_IN_SECONDS;

			try {
				$found = $due ? (array) $check->run() : null;
			} catch ( \Throwable $error ) {
				$found = null;
			}

			if ( null === $found ) {
				foreach ( $previous as $problem ) {
					if ( ( $problem['check'] ?? '' ) === $id ) {
						$problems[] = $problem;
					}
				}
				continue;
			}

			$state['ran'][ $id ] = $now;

			foreach ( $found as $item ) {
				// Keys become part of the fix and undo addresses.
				if ( ! is_array( $item ) || ! isset( $item['key'] ) || ! preg_match( '/^[A-Za-z0-9_-]{1,128}$/', (string) $item['key'] ) ) {
					continue;
				}

				$problem_id = $id . ':' . (string) $item['key'];
				$problems[] = array(
					'id'       => $problem_id,
					'check'    => $id,
					'key'      => (string) $item['key'],
					'modal'    => (int) ( $item['modal'] ?? 0 ),
					'severity' => 'error' === ( $item['severity'] ?? '' ) ? 'error' : 'warning',
					'data'     => is_array( $item['data'] ?? null ) ? $item['data'] : array(),
					'since'    => (int) ( $previous[ $problem_id ]['since'] ?? $now ),
				);
			}
		}

		$found_ids = array();

		foreach ( $problems as $problem ) {
			$found_ids[ $problem['id'] ] = true;
		}

		// An ignored problem stays ignored while it's found; once it's gone,
		// it shows again if it comes back.
		$state['ignored']  = array_intersect_key( $state['ignored'], $found_ids );
		$state['problems'] = array_values(
			array_filter(
				$problems,
				static function ( $problem ) use ( $state ) {
					return ! isset( $state['ignored'][ $problem['id'] ] );
				}
			)
		);
		$state['checked']  = $now;
		$state['fixed']    = array_filter(
			$state['fixed'],
			static function ( $fixed ) use ( $now ) {
				return $now - (int) ( $fixed['at'] ?? 0 ) < self::KEEP_FIXED;
			}
		);

		self::save( $state );

		return $state;
	}

	/**
	 * A stored problem.
	 *
	 * @param array<string, mixed> $state Results.
	 * @param string               $id    Problem id.
	 * @return array<string, mixed>|null
	 */
	private static function find( array $state, $id ) {
		foreach ( $state['problems'] as $problem ) {
			if ( ( $problem['id'] ?? '' ) === $id ) {
				return $problem;
			}
		}

		return null;
	}

	/**
	 * Whether the current user may act on a problem: fix it, undo the fix
	 * or ignore it.
	 *
	 * @param array<string, mixed> $problem Problem.
	 * @return bool
	 */
	public static function can_act( array $problem ) {
		$modal = (int) ( $problem['modal'] ?? 0 );

		return Page::can_view() && ( $modal ? current_user_can( 'edit_post', $modal ) : current_user_can( 'manage_options' ) );
	}

	/**
	 * Fixes a problem and keeps what's needed to undo it.
	 *
	 * @param string $id Problem id.
	 * @return array<string, mixed>|WP_Error The results for the Dashboard.
	 */
	public static function fix( $id ) {
		$state   = self::stored();
		$problem = self::find( $state, $id );
		$check   = $problem ? ( self::checks()[ $problem['check'] ] ?? null ) : null;

		if ( ! $problem || ! $check ) {
			return self::gone();
		}

		if ( ! self::can_act( $problem ) ) {
			return self::forbidden();
		}

		$undo = $check->fix( $problem );

		if ( is_wp_error( $undo ) ) {
			return $undo;
		}

		$state['problems']     = array_values(
			array_filter(
				$state['problems'],
				static function ( $item ) use ( $id ) {
					return ( $item['id'] ?? '' ) !== $id;
				}
			)
		);
		$state['fixed'][ $id ] = array_merge(
			$problem,
			array(
				'at'   => time(),
				'by'   => get_current_user_id(),
				'undo' => (array) $undo,
			)
		);

		self::save( $state );

		return self::for_dashboard();
	}

	/**
	 * Undoes a fix from the last day, and lists the problem again.
	 *
	 * @param string $id Problem id.
	 * @return array<string, mixed>|WP_Error The results for the Dashboard.
	 */
	public static function undo( $id ) {
		$state = self::stored();
		$fixed = $state['fixed'][ $id ] ?? null;
		$check = is_array( $fixed ) ? ( self::checks()[ $fixed['check'] ?? '' ] ?? null ) : null;

		if ( ! is_array( $fixed ) || ! $check ) {
			return self::gone();
		}

		if ( time() - (int) $fixed['at'] > self::UNDO_FOR ) {
			return new WP_Error( 'modal_kit_health_too_late', __( 'A fix can be undone for a day. Change the modal itself instead.', 'modal-kit' ), array( 'status' => 410 ) );
		}

		if ( ! self::can_act( $fixed ) ) {
			return self::forbidden();
		}

		$problem = array_diff_key( $fixed, array_flip( array( 'at', 'by', 'undo' ) ) );
		$result  = $check->undo( $problem, (array) $fixed['undo'] );

		if ( is_wp_error( $result ) ) {
			return $result;
		}

		unset( $state['fixed'][ $id ] );

		if ( ! self::find( $state, $id ) ) {
			$state['problems'][] = $problem;
		}

		self::save( $state );

		return self::for_dashboard();
	}

	/**
	 * Hides a problem while it's still found.
	 *
	 * @param string $id Problem id.
	 * @return array<string, mixed>|WP_Error The results for the Dashboard.
	 */
	public static function ignore( $id ) {
		$state   = self::stored();
		$problem = self::find( $state, $id );

		if ( ! $problem ) {
			return self::gone();
		}

		if ( ! self::can_act( $problem ) ) {
			return self::forbidden();
		}

		$state['ignored'][ $id ] = time();
		$state['problems']       = array_values(
			array_filter(
				$state['problems'],
				static function ( $item ) use ( $id ) {
					return ( $item['id'] ?? '' ) !== $id;
				}
			)
		);

		self::save( $state );

		return self::for_dashboard();
	}

	/**
	 * The error for a problem that's no longer there.
	 *
	 * @return WP_Error
	 */
	private static function gone() {
		return new WP_Error( 'modal_kit_health_gone', __( 'That problem is no longer listed. Check again to see what’s left.', 'modal-kit' ), array( 'status' => 404 ) );
	}

	/**
	 * The error for someone who can't change the modal.
	 *
	 * @return WP_Error
	 */
	private static function forbidden() {
		return new WP_Error( 'rest_forbidden', __( 'You can’t change that modal.', 'modal-kit' ), array( 'status' => rest_authorization_required_code() ) );
	}

	/**
	 * The results as the Dashboard shows them, in the reader's language:
	 * errors first, then warnings, newest first; fixes from the last day
	 * with Undo; how many were fixed this month; and modals about to go
	 * live.
	 *
	 * @return array<string, mixed>
	 */
	public static function for_dashboard() {
		$state    = self::stored();
		$checks   = self::checks();
		$now      = time();
		$problems = array();

		foreach ( $state['problems'] as $problem ) {
			$check = $checks[ $problem['check'] ?? '' ] ?? null;
			$modal = (int) ( $problem['modal'] ?? 0 );

			if ( ! $check || ! self::enabled( $problem['check'] ) || ( $modal && ! get_post( $modal ) ) ) {
				continue;
			}

			$shown   = $check->present( $problem );
			$can_act = self::can_act( $problem );
			$actions = array_values(
				array_filter(
					(array) ( $shown['actions'] ?? array() ),
					static function ( $action ) use ( $can_act ) {
						return 'link' === ( $action['type'] ?? '' ) || $can_act;
					}
				)
			);

			$problems[] = array(
				'id'       => (string) $problem['id'],
				'check'    => (string) $problem['check'],
				'modal'    => $modal,
				'severity' => (string) $problem['severity'],
				'since'    => (int) $problem['since'],
				'title'    => (string) ( $shown['title'] ?? '' ),
				'text'     => (string) ( $shown['text'] ?? '' ),
				'note'     => (string) ( $shown['note'] ?? '' ),
				'actions'  => $actions,
			);
		}

		usort(
			$problems,
			static function ( $a, $b ) {
				if ( $a['severity'] !== $b['severity'] ) {
					return 'error' === $a['severity'] ? -1 : 1;
				}

				return $b['since'] <=> $a['since'];
			}
		);

		$month = ( new DateTimeImmutable( 'first day of this month midnight', wp_timezone() ) )->getTimestamp();
		$fixed = array();
		$count = 0;

		foreach ( $state['fixed'] as $id => $entry ) {
			$check = $checks[ $entry['check'] ?? '' ] ?? null;
			$at    = (int) ( $entry['at'] ?? 0 );

			if ( ! $check ) {
				continue;
			}

			if ( $at >= $month ) {
				++$count;
			}

			$fixed[] = array(
				'id'      => (string) $id,
				'text'    => (string) $check->fixed_text( $entry ),
				'at'      => $at,
				'canUndo' => $now - $at <= self::UNDO_FOR && self::can_act( $entry ),
				'recent'  => $now - $at <= self::UNDO_FOR,
				'month'   => $at >= $month,
			);
		}

		usort(
			$fixed,
			static function ( $a, $b ) {
				return $b['at'] <=> $a['at'];
			}
		);

		return array(
			'checked'        => (int) $state['checked'],
			'hourly'         => (bool) Settings::value( 'health_settings', 'hourly' ),
			'problems'       => $problems,
			'fixed'          => $fixed,
			'fixedThisMonth' => $count,
			'upcoming'       => self::upcoming(),
			'clashNote'      => self::enabled( Checks\ThemeClash::ID ),
		);
	}

	/**
	 * Modals going live in the next 30 days.
	 *
	 * @return array<int, array{id: int, title: string, starts: string, editUrl: string}>
	 */
	private static function upcoming() {
		$now   = time();
		$until = $now + 30 * DAY_IN_SECONDS;
		$rows  = array();
		$ids   = array_merge(
			ModalList::ids_for_view( 'scheduled' ),
			get_posts(
				array(
					'post_type'      => PostType::NAME,
					'post_status'    => 'future',
					'posts_per_page' => 100,
					'fields'         => 'ids',
					'no_found_rows'  => true,
				)
			)
		);

		foreach ( array_unique( array_map( 'intval', $ids ) ) as $id ) {
			$post = get_post( $id );

			if ( ! $post || ! current_user_can( 'edit_post', $id ) ) {
				continue;
			}

			$start = 'future' === $post->post_status
				? (int) strtotime( $post->post_date_gmt . ' UTC' )
				: (int) strtotime( (string) Meta::get( $id, 'rules' )['schedule']['start'] );

			if ( $start <= $now || $start > $until ) {
				continue;
			}

			$rows[] = array(
				'id'      => $id,
				'title'   => html_entity_decode( get_the_title( $post ), ENT_QUOTES, 'UTF-8' ),
				'starts'  => wp_date( 'Y-m-d H:i', $start ),
				'at'      => $start,
				'editUrl' => (string) get_edit_post_link( $id, 'raw' ),
			);
		}

		usort(
			$rows,
			static function ( $a, $b ) {
				return $a['at'] <=> $b['at'];
			}
		);

		return $rows;
	}

	/**
	 * Where the browser reports what the theme does to a modal's buttons, for
	 * someone who can see the Dashboard looking at the site. Null for
	 * everyone else, a static export and the Settings preview.
	 *
	 * @return array{url: string, nonce: string}|null
	 */
	public static function clash_report() {
		if ( ! is_user_logged_in() || ! self::enabled( Checks\ThemeClash::ID ) || Preview::is_request() || ! Page::can_view() ) {
			return null;
		}

		if ( isset( $_GET['simply_static_page'] ) ) { // phpcs:ignore WordPress.Security.NonceVerification.Recommended -- Read-only flag.
			return null;
		}

		return array(
			'url'   => rest_url( 'modal-kit/v1/health/report' ),
			'nonce' => wp_create_nonce( 'wp_rest' ),
		);
	}
}
