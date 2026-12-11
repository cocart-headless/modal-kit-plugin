<?php
/**
 * Pause all modals: one switch that stops every modal on the site.
 *
 * @package ModalKit
 */

namespace ModalKit;

use DateTimeImmutable;
use ModalKit\Admin\SettingsPage;
use ModalKit\Dashboard\Data;
use ModalKit\Dashboard\Page;
use WP_Admin_Bar;
use WP_Error;

defined( 'ABSPATH' ) || exit;

/**
 * While paused, the renderer prints no modals. A pause can end on its own:
 * one cron event at the resume time, and a resume time in the past counts as
 * resumed wherever the state is read, so a late cron can't keep modals off.
 * A static export carries the state it had when it was made.
 */
final class Pause {

	/**
	 * Option: { by, at, reason, resume_at, history }. `at` is 0 when not paused.
	 */
	const OPTION = 'modal_kit_paused';

	/**
	 * Cron hook that resumes at the chosen time.
	 */
	const HOOK = 'modal_kit_resume';

	/**
	 * How many pauses and resumes the history keeps.
	 */
	const HISTORY = 10;

	/**
	 * Longest reason, in characters.
	 */
	const REASON_LENGTH = 200;

	/**
	 * Registers hooks.
	 *
	 * @return void
	 */
	public function register_hooks() {
		add_action( self::HOOK, array( __CLASS__, 'resume_when_due' ) );
		add_action( 'admin_init', array( __CLASS__, 'catch_up' ) );
		add_action( 'admin_bar_menu', array( __CLASS__, 'admin_bar' ), 100 );
		add_action( 'admin_enqueue_scripts', array( __CLASS__, 'admin_bar_style' ) );
		add_action( 'wp_enqueue_scripts', array( __CLASS__, 'admin_bar_style' ) );
		add_action( 'admin_notices', array( __CLASS__, 'notice' ) );
		add_action( 'admin_post_modal_kit_resume', array( __CLASS__, 'resume_from_form' ) );
	}

	/**
	 * The stored state, with every key.
	 *
	 * @return array{by: int, at: int, reason: string, resume_at: int, history: array<int, array<string, mixed>>}
	 */
	public static function raw() {
		$value = get_option( self::OPTION, array() );
		$value = is_array( $value ) ? $value : array();

		return array(
			'by'        => (int) ( $value['by'] ?? 0 ),
			'at'        => (int) ( $value['at'] ?? 0 ),
			'reason'    => (string) ( $value['reason'] ?? '' ),
			'resume_at' => (int) ( $value['resume_at'] ?? 0 ),
			'history'   => array_values( array_filter( (array) ( $value['history'] ?? array() ), 'is_array' ) ),
		);
	}

	/**
	 * Whether modals are paused now. A resume time that has passed counts
	 * as resumed, whether or not the cron event has run.
	 *
	 * @param int|null $now Unix time (default: now).
	 * @return bool
	 */
	public static function is_paused( $now = null ) {
		$state = self::raw();
		$now   = null === $now ? time() : (int) $now;

		return $state['at'] > 0 && ( 0 === $state['resume_at'] || $state['resume_at'] > $now );
	}

	/**
	 * Whether the current user can pause and resume.
	 *
	 * @return bool
	 */
	public static function can_pause() {
		return current_user_can( Access::enforced() ? Access::PAUSE : 'manage_options' );
	}

	/**
	 * Pauses every modal.
	 *
	 * @param string $reason    Why (optional, shown to the site's team).
	 * @param int    $resume_at Unix time to resume at, or 0 to wait for someone.
	 * @param int    $user_id   Who paused.
	 * @return true|WP_Error
	 */
	public static function pause( $reason, $resume_at, $user_id ) {
		$now       = time();
		$resume_at = max( 0, (int) $resume_at );
		$reason    = trim( sanitize_text_field( (string) $reason ) );

		if ( $resume_at && $resume_at <= $now ) {
			return new WP_Error( 'modal_kit_resume_past', __( 'Choose a time to resume that’s still to come.', 'modal-kit' ), array( 'status' => 400 ) );
		}

		if ( function_exists( 'mb_substr' ) ) {
			$reason = mb_substr( $reason, 0, self::REASON_LENGTH );
		} else {
			$reason = substr( $reason, 0, self::REASON_LENGTH );
		}

		$state = self::raw();

		$state['by']        = (int) $user_id;
		$state['at']        = $now;
		$state['reason']    = $reason;
		$state['resume_at'] = $resume_at;
		$state['history']   = self::log(
			$state['history'],
			array(
				'action'    => 'pause',
				'by'        => (int) $user_id,
				'at'        => $now,
				'reason'    => $reason,
				'resume_at' => $resume_at,
			)
		);

		update_option( self::OPTION, $state, true );

		wp_clear_scheduled_hook( self::HOOK );

		if ( $resume_at ) {
			wp_schedule_single_event( $resume_at, self::HOOK );
		}

		/**
		 * Fires after every modal is paused.
		 *
		 * @param array<string, mixed> $state The new state.
		 */
		do_action( 'modal_kit_paused', $state );

		return true;
	}

	/**
	 * Resumes every modal.
	 *
	 * @param int  $user_id Who resumed (0 when it resumed on its own).
	 * @param bool $auto    Whether it resumed on its own at the chosen time.
	 * @return bool Whether anything was paused.
	 */
	public static function resume( $user_id, $auto = false ) {
		$state = self::raw();

		if ( ! $state['at'] ) {
			return false;
		}

		$state['history']   = self::log(
			$state['history'],
			array(
				'action' => 'resume',
				'by'     => $auto ? 0 : (int) $user_id,
				// On its own: when it was due, even if cron ran late.
				'at'     => $auto && $state['resume_at'] ? $state['resume_at'] : time(),
				'auto'   => (bool) $auto,
			)
		);
		$state['by']        = 0;
		$state['at']        = 0;
		$state['reason']    = '';
		$state['resume_at'] = 0;

		update_option( self::OPTION, $state, true );
		wp_clear_scheduled_hook( self::HOOK );

		/**
		 * Fires after modals are resumed.
		 *
		 * @param bool $auto Whether they resumed on their own.
		 */
		do_action( 'modal_kit_resumed', (bool) $auto );

		return true;
	}

	/**
	 * Adds an entry to the history, newest first, keeping the last few.
	 *
	 * @param array<int, array<string, mixed>> $history History.
	 * @param array<string, mixed>             $entry   Entry.
	 * @return array<int, array<string, mixed>>
	 */
	private static function log( array $history, array $entry ) {
		array_unshift( $history, $entry );

		return array_slice( $history, 0, self::HISTORY );
	}

	/**
	 * Cron: resumes when the chosen time has come.
	 *
	 * @return void
	 */
	public static function resume_when_due() {
		$state = self::raw();

		if ( $state['at'] && $state['resume_at'] && $state['resume_at'] <= time() ) {
			self::resume( 0, true );
		}
	}

	/**
	 * On admin screens: records a resume whose cron hasn't run yet, and puts
	 * back a lost cron event (after the plugin was turned off and on again).
	 *
	 * @return void
	 */
	public static function catch_up() {
		$state = self::raw();

		if ( ! $state['at'] || ! $state['resume_at'] ) {
			return;
		}

		if ( $state['resume_at'] <= time() ) {
			self::resume( 0, true );
		} elseif ( ! wp_next_scheduled( self::HOOK ) ) {
			wp_schedule_single_event( $state['resume_at'], self::HOOK );
		}
	}

	/**
	 * Deactivation: the event would run without the plugin.
	 *
	 * @return void
	 */
	public static function deactivate() {
		wp_clear_scheduled_hook( self::HOOK );
	}

	/**
	 * A time as people read it: "today at 13:40", "tomorrow at 09:00" or
	 * "Dec 5 at 18:00", in the site's time zone.
	 *
	 * @param int      $time Unix time.
	 * @param int|null $now  Unix time (default: now).
	 * @return string
	 */
	public static function when( $time, $now = null ) {
		$zone  = wp_timezone();
		$now   = null === $now ? time() : (int) $now;
		$today = ( new DateTimeImmutable( '@' . $now ) )->setTimezone( $zone )->format( 'Y-m-d' );
		$day   = ( new DateTimeImmutable( '@' . $time ) )->setTimezone( $zone );
		$hour  = wp_date( 'H:i', $time );
		$date  = $day->format( 'Y-m-d' );

		if ( $date === $today ) {
			/* translators: %s: time, e.g. 18:00. */
			return sprintf( __( 'today at %s', 'modal-kit' ), $hour );
		}

		if ( ( new DateTimeImmutable( $today, $zone ) )->modify( '+1 day' )->format( 'Y-m-d' ) === $date ) {
			/* translators: %s: time, e.g. 09:00. */
			return sprintf( __( 'tomorrow at %s', 'modal-kit' ), $hour );
		}

		if ( ( new DateTimeImmutable( $today, $zone ) )->modify( '-1 day' )->format( 'Y-m-d' ) === $date ) {
			/* translators: %s: time, e.g. 09:00. */
			return sprintf( __( 'yesterday at %s', 'modal-kit' ), $hour );
		}

		/* translators: 1: date, e.g. Dec 5, 2: time, e.g. 18:00. */
		return sprintf( __( '%1$s at %2$s', 'modal-kit' ), wp_date( __( 'M j', 'modal-kit' ), $time ), $hour );
	}

	/**
	 * The times offered for resuming on its own, in the site's time zone:
	 * in an hour and in three (on the hour), this evening, tomorrow morning,
	 * and in a week.
	 *
	 * @param int|null $now Unix time (default: now).
	 * @return array<int, array{at: int, label: string, default: bool}>
	 */
	public static function choices( $now = null ) {
		$zone    = wp_timezone();
		$now     = null === $now ? time() : (int) $now;
		$local   = ( new DateTimeImmutable( '@' . $now ) )->setTimezone( $zone );
		$hour    = $local->setTime( (int) $local->format( 'H' ), 0 );
		$times   = array(
			$hour->modify( '+1 hour' ),
			$hour->modify( '+3 hours' ),
			$local->setTime( 18, 0 ),
			$local->modify( '+1 day' )->setTime( 9, 0 ),
			$local->modify( '+7 days' )->setTime( 9, 0 ),
		);
		$seen    = array();
		$choices = array();

		foreach ( $times as $time ) {
			$at = $time->getTimestamp();

			// At least half an hour away, and each time once.
			if ( $at < $now + 30 * MINUTE_IN_SECONDS || isset( $seen[ $at ] ) ) {
				continue;
			}

			$seen[ $at ] = true;
			$choices[]   = array(
				'at'      => $at,
				'label'   => self::choice_label( $at, $now ),
				'default' => false,
			);
		}

		usort(
			$choices,
			static function ( $a, $b ) {
				return $a['at'] <=> $b['at'];
			}
		);

		// This evening when it's still to come, else the earliest.
		$evening = $local->setTime( 18, 0 )->getTimestamp();
		$pick    = 0;

		foreach ( $choices as $index => $choice ) {
			if ( $choice['at'] === $evening ) {
				$pick = $index;
			}
		}

		if ( $choices ) {
			$choices[ $pick ]['default'] = true;
		}

		return $choices;
	}

	/**
	 * A resume time's label in the list: "Today 18:00", "Tomorrow 09:00",
	 * or "Thu, Dec 11 09:00".
	 *
	 * @param int $time Unix time.
	 * @param int $now  Unix time.
	 * @return string
	 */
	private static function choice_label( $time, $now ) {
		$zone  = wp_timezone();
		$today = ( new DateTimeImmutable( '@' . $now ) )->setTimezone( $zone )->format( 'Y-m-d' );
		$date  = ( new DateTimeImmutable( '@' . $time ) )->setTimezone( $zone )->format( 'Y-m-d' );
		$hour  = wp_date( 'H:i', $time );

		if ( $date === $today ) {
			/* translators: %s: time, e.g. 18:00. */
			return sprintf( __( 'Today %s', 'modal-kit' ), $hour );
		}

		if ( ( new DateTimeImmutable( $today, $zone ) )->modify( '+1 day' )->format( 'Y-m-d' ) === $date ) {
			/* translators: %s: time, e.g. 09:00. */
			return sprintf( __( 'Tomorrow %s', 'modal-kit' ), $hour );
		}

		/* translators: 1: day and date, e.g. Thu, Dec 11, 2: time, e.g. 09:00. */
		return sprintf( __( '%1$s %2$s', 'modal-kit' ), wp_date( __( 'D, M j', 'modal-kit' ), $time ), $hour );
	}

	/**
	 * A user's display name, or "someone" when the account is gone.
	 *
	 * @param int $user_id User ID.
	 * @return string
	 */
	private static function name( $user_id ) {
		$user = $user_id ? get_userdata( (int) $user_id ) : false;

		return $user ? (string) $user->display_name : __( 'someone', 'modal-kit' );
	}

	/**
	 * The banner's sentence: who paused, when, why and when it resumes.
	 *
	 * @param array<string, mixed> $state State from raw().
	 * @return string
	 */
	public static function sentence( array $state ) {
		$who  = self::name( (int) $state['by'] );
		$when = self::when( (int) $state['at'] );

		$text = '' !== $state['reason']
			/* translators: 1: user name, 2: when, e.g. "today at 13:40", 3: reason. */
			? sprintf( __( 'Paused by %1$s %2$s for “%3$s”.', 'modal-kit' ), $who, $when, $state['reason'] )
			/* translators: 1: user name, 2: when, e.g. "today at 13:40". */
			: sprintf( __( 'Paused by %1$s %2$s.', 'modal-kit' ), $who, $when );

		$text .= ' ' . __( 'Visitors see no modals. Schedules keep running, so each modal comes back as its own schedule says.', 'modal-kit' );

		$text .= ' ' . ( $state['resume_at']
			/* translators: %s: when, e.g. "today at 18:00". */
			? sprintf( __( 'Resumes on its own %s.', 'modal-kit' ), self::when( (int) $state['resume_at'] ) )
			: __( 'Modals stay off until someone resumes them.', 'modal-kit' ) );

		return $text;
	}

	/**
	 * What the Dashboard, Settings and the command palette need.
	 *
	 * @return array<string, mixed>
	 */
	public static function data() {
		$state  = self::raw();
		$paused = self::is_paused();

		if ( ! $paused ) {
			$state['by']        = 0;
			$state['at']        = 0;
			$state['reason']    = '';
			$state['resume_at'] = 0;
		}

		$history = array();

		foreach ( $state['history'] as $entry ) {
			$history[] = array(
				'action' => 'resume' === ( $entry['action'] ?? '' ) ? 'resume' : 'pause',
				'by'     => ! empty( $entry['auto'] ) ? '' : self::name( (int) ( $entry['by'] ?? 0 ) ),
				'at'     => (int) ( $entry['at'] ?? 0 ),
				'when'   => self::when( (int) ( $entry['at'] ?? 0 ) ),
				'reason' => (string) ( $entry['reason'] ?? '' ),
				'auto'   => ! empty( $entry['auto'] ),
			);
		}

		return array(
			'paused'   => $paused,
			'at'       => $state['at'],
			'by'       => $paused ? self::name( $state['by'] ) : '',
			'reason'   => $state['reason'],
			'resumeAt' => $state['resume_at'],
			'since'    => $paused ? wp_date( 'H:i', $state['at'] ) : '',
			'resumes'  => $paused && $state['resume_at'] ? self::when( $state['resume_at'] ) : '',
			'sentence' => $paused ? self::sentence( $state ) : '',
			'live'     => Data::modal_counts()['live'],
			'choices'  => self::choices(),
			'history'  => $history,
			'canPause' => self::can_pause(),
		);
	}

	/**
	 * "Modals paused" in the admin bar, for people who can see the
	 * Dashboard. In wp-admin it's always there, hidden while modals run, so
	 * pausing from a screen shows it without a reload.
	 *
	 * @param WP_Admin_Bar $bar Admin bar.
	 * @return void
	 */
	public static function admin_bar( $bar ) {
		if ( ! $bar instanceof WP_Admin_Bar || ! is_user_logged_in() || ! Page::can_view() ) {
			return;
		}

		$paused = self::is_paused();

		if ( ! $paused && ! is_admin() ) {
			return;
		}

		$bar->add_node(
			array(
				'id'    => 'modal-kit-paused',
				'title' => '<span class="modal-kit-paused__icon" aria-hidden="true"></span><span class="ab-label">' . esc_html__( 'Modals paused', 'modal-kit' ) . '</span>',
				'href'  => Page::url(),
				'meta'  => array(
					'class' => 'modal-kit-paused' . ( $paused ? '' : ' is-off' ),
				),
			)
		);
	}

	/**
	 * The admin bar item's look.
	 *
	 * @return void
	 */
	public static function admin_bar_style() {
		if ( ! is_admin_bar_showing() || ! is_user_logged_in() || ! Page::can_view() ) {
			return;
		}

		wp_add_inline_style(
			'admin-bar',
			'#wpadminbar .modal-kit-paused.is-off{display:none}#wpadminbar .modal-kit-paused>.ab-item{display:flex;align-items:center;gap:6px;background:#dba617;color:#1d2327}#wpadminbar .modal-kit-paused>.ab-item:hover,#wpadminbar .modal-kit-paused>.ab-item:focus{background:#c08c00;color:#1d2327}#wpadminbar .modal-kit-paused .ab-label{color:#1d2327}#wpadminbar .modal-kit-paused__icon{display:inline-block;width:10px;height:12px;border-left:3px solid currentColor;border-right:3px solid currentColor;box-sizing:border-box}@media screen and (max-width:782px){#wpadminbar li.modal-kit-paused{display:block}#wpadminbar .modal-kit-paused>.ab-item{padding:0 12px;height:46px}#wpadminbar .modal-kit-paused .ab-label{display:none}#wpadminbar .modal-kit-paused__icon{width:14px;height:18px;border-width:4px}}'
		);
	}

	/**
	 * The banner on Modal Kit's screens that have no app of their own (the
	 * Dashboard and Settings draw theirs).
	 *
	 * @return void
	 */
	public static function notice() {
		if ( ! self::is_paused() || ! Page::can_view() || ! function_exists( 'get_current_screen' ) ) {
			return;
		}

		$screen = get_current_screen();

		if ( ! $screen || PostType::NAME !== $screen->post_type || $screen->is_block_editor() ) {
			return;
		}

		// phpcs:ignore WordPress.Security.NonceVerification.Recommended -- Which page, not a form submission.
		$page = isset( $_GET['page'] ) ? sanitize_key( wp_unslash( $_GET['page'] ) ) : '';

		if ( in_array( $page, array( Page::SLUG, SettingsPage::SLUG ), true ) ) {
			return;
		}

		echo '<div class="notice notice-warning modal-kit-paused-notice" id="modal-kit-paused-notice"><div class="modal-kit-paused-notice__text"><p><strong>' . esc_html__( 'All modals are paused', 'modal-kit' ) . '</strong></p><p>' . esc_html( self::sentence( self::raw() ) ) . '</p></div>';

		if ( self::can_pause() ) {
			echo '<form method="post" action="' . esc_url( admin_url( 'admin-post.php' ) ) . '">';
			echo '<input type="hidden" name="action" value="modal_kit_resume">';
			wp_nonce_field( 'modal_kit_resume' );
			echo '<input type="hidden" name="_wp_http_referer" value="' . esc_attr( wp_unslash( $_SERVER['REQUEST_URI'] ?? '' ) ) . '">'; // phpcs:ignore WordPress.Security.ValidatedSanitizedInput.InputNotSanitized -- Escaped; core's own referer field does the same.
			echo '<button type="submit" class="button button-primary">' . esc_html__( 'Resume all now', 'modal-kit' ) . '</button>';
			echo '</form>';
		}

		echo '</div>';
		echo '<style>.modal-kit-paused-notice{display:flex;align-items:center;gap:16px;flex-wrap:wrap;border-left-color:#dba617}.modal-kit-paused-notice__text{flex:1 1 320px}.modal-kit-paused-notice__text p{margin:.5em 0}.modal-kit-paused-notice form{margin:8px 0}@media screen and (max-width:782px){.modal-kit-paused-notice form,.modal-kit-paused-notice .button{width:100%}.modal-kit-paused-notice .button{min-height:44px}}</style>';
	}

	/**
	 * The banner's Resume all now button.
	 *
	 * @return void
	 */
	public static function resume_from_form() {
		check_admin_referer( 'modal_kit_resume' );

		if ( ! self::can_pause() ) {
			wp_die( esc_html__( 'Sorry, you aren’t allowed to resume modals.', 'modal-kit' ), 403 );
		}

		self::resume( get_current_user_id() );

		wp_safe_redirect( wp_get_referer() ? wp_get_referer() : Page::url() );
		exit;
	}
}
