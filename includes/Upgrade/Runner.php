<?php
/**
 * Runs the data upgrades a site hasn't had yet.
 *
 * @package ModalKit
 */

namespace ModalKit\Upgrade;

defined( 'ABSPATH' ) || exit;

/**
 * Compares the site's data version (`modal_kit_db_version`) with the one
 * this release needs, and runs each routine in between once, in order. Each
 * routine only adds, so running one twice changes nothing.
 *
 * Runs on activation and on the first admin request after an update. On a
 * network, each site upgrades on its own first admin request.
 */
final class Runner {

	/**
	 * Option holding the site's data version.
	 */
	const OPTION = 'modal_kit_db_version';

	/**
	 * Routines by the version they bring the data to.
	 *
	 * @var array<string, class-string>
	 */
	const ROUTINES = array(
		'1.1.0' => To_1_1_0::class,
	);

	/**
	 * Registers hooks.
	 *
	 * @return void
	 */
	public function register_hooks() {
		add_action( 'admin_init', array( __CLASS__, 'maybe_run' ), 1 );
	}

	/**
	 * Activation: a new site gets the current data straight away. A network
	 * activation leaves each site to its own first admin request.
	 *
	 * @param bool $network_wide Network activation.
	 * @return void
	 */
	public static function activate( $network_wide = false ) {
		if ( ! $network_wide ) {
			self::maybe_run();
		}
	}

	/**
	 * The site's data version ('0' before 1.1.0).
	 *
	 * @return string
	 */
	public static function version() {
		return (string) get_option( self::OPTION, '0' );
	}

	/**
	 * Runs whatever this site still needs.
	 *
	 * @return void
	 */
	public static function maybe_run() {
		$current = self::version();

		if ( version_compare( $current, MODAL_KIT_DB_VERSION, '>=' ) ) {
			return;
		}

		foreach ( self::ROUTINES as $version => $routine ) {
			if ( version_compare( $current, $version, '<' ) && version_compare( $version, MODAL_KIT_DB_VERSION, '<=' ) ) {
				$routine::run();
				update_option( self::OPTION, $version );
				$current = $version;
			}
		}

		/**
		 * Fires after the site's data is upgraded.
		 *
		 * @param string $current The data version now.
		 */
		do_action( 'modal_kit_upgraded', $current );
	}
}
