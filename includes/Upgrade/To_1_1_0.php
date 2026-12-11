<?php
/**
 * Data for 1.1.0.
 *
 * @package ModalKit
 */

namespace ModalKit\Upgrade;

use ModalKit\Access;
use ModalKit\Settings;
use ModalKit\Usage;

defined( 'ABSPATH' ) || exit;

/**
 * Adds what 1.1.0 stores, next to what 1.0.2 stored: the new options with
 * their defaults, the capabilities on roles and the usage counts table. It never changes a 1.0.2
 * option, a modal or anything on the front end, so going back to 1.0.2
 * keeps everything, and coming back to 1.1.0 finds its own options as they
 * were left.
 */
final class To_1_1_0 {

	/**
	 * Options new in 1.1.0 (Settings tabs).
	 */
	const OPTIONS = array( 'usage', 'health_settings', 'dashboard_settings' );

	/**
	 * Runs the upgrade. Safe to run again.
	 *
	 * @return void
	 */
	public static function run() {
		foreach ( self::OPTIONS as $tab ) {
			$schema = Settings::schema( $tab );

			if ( isset( $schema['default'] ) ) {
				// add_option() leaves an option that's already there alone.
				add_option( Settings::PREFIX . $tab, $schema['default'] );
			}
		}

		Access::grant_defaults();
		Usage::create_table();

		/**
		 * Fires while the 1.1.0 upgrade runs, for add-ons with their own
		 * 1.1.0 data.
		 */
		do_action( 'modal_kit_upgrade_1_1_0' );
	}
}
