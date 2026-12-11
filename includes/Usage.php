<?php
/**
 * Usage counts.
 *
 * @package ModalKit
 */

namespace ModalKit;

use DateTimeImmutable;

defined( 'ABSPATH' ) || exit;

/**
 * Counts how modals are used: daily totals per modal and device class in
 * `{prefix}mk_stats_daily`. Nothing personal is stored and no cookies are
 * set. The browser sends its counts to POST /modal-kit/v1/events
 * (Rest\Events); a nightly event deletes days older than the chosen
 * retention.
 */
final class Usage {

	/**
	 * Table name, without the site's prefix.
	 */
	const TABLE = 'mk_stats_daily';

	/**
	 * Each event the browser sends, and the column it adds to.
	 */
	const COLUMNS = array(
		'armed'       => 'armed',
		'shown'       => 'shown',
		'click'       => 'clicks',
		'quick_close' => 'quick_closes',
	);

	/**
	 * Device classes, from the viewport width.
	 */
	const DEVICES = array( 'mobile', 'tablet', 'desktop' );

	/**
	 * The nightly clean-up.
	 */
	const PRUNE_HOOK = 'modal_kit_usage_prune';

	/**
	 * Registers hooks.
	 *
	 * @return void
	 */
	public function register_hooks() {
		add_action( 'init', array( __CLASS__, 'schedule' ) );
		add_action( self::PRUNE_HOOK, array( __CLASS__, 'run_prune' ) );
		add_action( 'admin_init', array( __CLASS__, 'privacy_policy' ) );
	}

	/**
	 * The table's full name on the current site.
	 *
	 * @return string
	 */
	public static function table() {
		global $wpdb;

		return $wpdb->prefix . self::TABLE;
	}

	/**
	 * Creates the table, or brings it up to date. Safe to run again.
	 *
	 * @return void
	 */
	public static function create_table() {
		global $wpdb;

		require_once ABSPATH . 'wp-admin/includes/upgrade.php';

		$table   = self::table();
		$charset = $wpdb->get_charset_collate();

		// dbDelta() wants two spaces after PRIMARY KEY and one key per line.
		dbDelta(
			"CREATE TABLE {$table} (
				modal_id bigint(20) unsigned NOT NULL,
				day date NOT NULL,
				device varchar(8) NOT NULL,
				armed int(10) unsigned NOT NULL DEFAULT 0,
				shown int(10) unsigned NOT NULL DEFAULT 0,
				clicks int(10) unsigned NOT NULL DEFAULT 0,
				quick_closes int(10) unsigned NOT NULL DEFAULT 0,
				UNIQUE KEY modal_day_device (modal_id,day,device),
				KEY day (day)
			) {$charset};"
		);
	}

	/**
	 * The site's usage settings.
	 *
	 * @return array{count: bool, excludeAdmins: bool, months: int}
	 */
	public static function settings() {
		$settings = Settings::get( 'usage' );

		/**
		 * Filters the usage settings, for an add-on that counts modals itself
		 * (see `modal_kit_usage_counter`) and holds these settings.
		 *
		 * @param array{count: bool, excludeAdmins: bool, months: int} $settings Settings.
		 */
		$settings = (array) apply_filters(
			'modal_kit_usage_settings',
			array(
				'count'         => (bool) ( $settings['count'] ?? true ),
				'excludeAdmins' => (bool) ( $settings['excludeAdmins'] ?? false ),
				'months'        => max( 1, (int) ( $settings['months'] ?? 13 ) ),
			)
		);

		return array(
			'count'         => (bool) ( $settings['count'] ?? true ),
			'excludeAdmins' => (bool) ( $settings['excludeAdmins'] ?? false ),
			'months'        => max( 1, (int) ( $settings['months'] ?? 13 ) ),
		);
	}

	/**
	 * Whether Modal Kit's own counter runs. An add-on that counts the same
	 * events itself switches it off, so nothing is counted twice. Such an
	 * add-on still adds them to this table (with record()), so everything
	 * that reads the counts keeps working.
	 *
	 * @return bool
	 */
	public static function own_counter() {
		/**
		 * Filters whether Modal Kit counts how modals are used. Return false
		 * from an add-on that counts them itself; it adds them to the table
		 * with ModalKit\Usage::record().
		 *
		 * @param bool $counts Whether Modal Kit counts.
		 */
		return (bool) apply_filters( 'modal_kit_usage_counter', true );
	}

	/**
	 * Whether the site counts how modals are used, with Modal Kit's counter
	 * or an add-on's.
	 *
	 * @return bool
	 */
	public static function counting() {
		return self::settings()['count'];
	}

	/**
	 * Whether pages send counts to Modal Kit's own endpoint: the site counts
	 * and the counter is Modal Kit's.
	 *
	 * @return bool
	 */
	public static function sends() {
		return self::counting() && self::own_counter();
	}

	/**
	 * Where this page sends its counts, or '' when it sends none: counting
	 * is off, the page is a preview, the visitor is an administrator the
	 * site leaves out, or the page is being exported to static files.
	 *
	 * @return string
	 */
	public static function endpoint() {
		$settings = self::settings();
		$counts   = self::sends() && ! Rules::is_preview();

		if ( $counts && $settings['excludeAdmins'] && current_user_can( 'manage_options' ) ) {
			$counts = false;
		}

		// Simply Static fetches each page with ?simply_static_page=: the
		// export has no site to count on.
		if ( isset( $_GET['simply_static_page'] ) ) { // phpcs:ignore WordPress.Security.NonceVerification.Recommended -- Read-only flag.
			$counts = false;
		}

		/**
		 * Filters whether this page sends usage counts to the site (turn it
		 * off for other static exporters).
		 *
		 * @param bool $counts Whether it does.
		 */
		$counts = (bool) apply_filters( 'modal_kit_usage_count_request', $counts );

		return $counts ? rest_url( Rest\Events::NAMESPACE . '/events' ) : '';
	}

	/**
	 * Today in the site's time zone (Y-m-d).
	 *
	 * @return string
	 */
	public static function today() {
		return current_time( 'Y-m-d' );
	}

	/**
	 * Adds counts to today's rows, in one query.
	 *
	 * @param array<string, array<string, int>> $rows Counts by "modal_id:device", then by column.
	 * @param string                            $day  Day (Y-m-d); today by default.
	 * @return bool Whether the query ran.
	 */
	public static function record( $rows, $day = '' ) {
		global $wpdb;

		if ( ! $rows ) {
			return false;
		}

		$day          = '' === $day ? self::today() : $day;
		$values       = array();
		$placeholders = array();

		foreach ( $rows as $key => $counts ) {
			list( $modal_id, $device ) = explode( ':', (string) $key, 2 );

			$placeholders[] = '(%d, %s, %s, %d, %d, %d, %d)';
			array_push(
				$values,
				(int) $modal_id,
				$day,
				$device,
				(int) ( $counts['armed'] ?? 0 ),
				(int) ( $counts['shown'] ?? 0 ),
				(int) ( $counts['clicks'] ?? 0 ),
				(int) ( $counts['quick_closes'] ?? 0 )
			);
		}

		// phpcs:disable WordPress.DB.PreparedSQL.InterpolatedNotPrepared, WordPress.DB.PreparedSQLPlaceholders.UnfinishedPrepare, WordPress.DB.PreparedSQLPlaceholders.ReplacementsWrongNumber, WordPress.DB.PreparedSQL.NotPrepared, WordPress.DB.DirectDatabaseQuery -- The placeholders are built above, one group per row; counts change on every request.
		$result = $wpdb->query(
			$wpdb->prepare(
				'INSERT INTO %i (modal_id, day, device, armed, shown, clicks, quick_closes) VALUES ' . implode( ', ', $placeholders ) . ' ON DUPLICATE KEY UPDATE armed = armed + VALUES(armed), shown = shown + VALUES(shown), clicks = clicks + VALUES(clicks), quick_closes = quick_closes + VALUES(quick_closes)',
				self::table(),
				...$values
			)
		);
		// phpcs:enable

		return false !== $result;
	}

	/**
	 * Schedules the nightly clean-up.
	 *
	 * @return void
	 */
	public static function schedule() {
		if ( ! wp_next_scheduled( self::PRUNE_HOOK ) ) {
			// Early in the morning, site time, when sites are quietest.
			$next = ( new DateTimeImmutable( 'tomorrow 03:00', wp_timezone() ) )->getTimestamp();
			wp_schedule_event( $next, 'daily', self::PRUNE_HOOK );
		}
	}

	/**
	 * Deactivation: stops the clean-up.
	 *
	 * @return void
	 */
	public static function deactivate() {
		wp_clear_scheduled_hook( self::PRUNE_HOOK );
	}

	/**
	 * Deletes days older than the chosen retention.
	 *
	 * @return int Rows deleted.
	 */
	public static function prune() {
		global $wpdb;

		$cutoff = ( new DateTimeImmutable( 'today', wp_timezone() ) )
			->modify( '-' . self::settings()['months'] . ' months' )
			->format( 'Y-m-d' );

		// phpcs:ignore WordPress.DB.DirectDatabaseQuery -- A clean-up of the plugin's own table.
		$deleted = $wpdb->query( $wpdb->prepare( 'DELETE FROM %i WHERE day < %s', self::table(), $cutoff ) );

		return (int) $deleted;
	}

	/**
	 * The nightly clean-up.
	 *
	 * @return void
	 */
	public static function run_prune() {
		self::prune();
	}

	/**
	 * The suggested privacy policy text.
	 *
	 * @return string
	 */
	public static function policy_text() {
		return __( 'This site uses Modal Kit to count how often its pop-ups are shown and clicked. Counts are daily totals per pop-up and device type. No cookies are set and no personal data, IP address or identifier is stored.', 'modal-kit' );
	}

	/**
	 * Offers the text in Settings → Privacy's policy guide while the site
	 * counts.
	 *
	 * @return void
	 */
	public static function privacy_policy() {
		if ( function_exists( 'wp_add_privacy_policy_content' ) && self::counting() ) {
			wp_add_privacy_policy_content( __( 'Modal Kit', 'modal-kit' ), wpautop( esc_html( self::policy_text() ) ) );
		}
	}
}
