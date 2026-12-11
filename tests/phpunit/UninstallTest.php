<?php
/**
 * The "delete everything" switch has to survive for a plugin that requires this
 * one, because the Plugins screen can delete this plugin first. Each test runs
 * in its own process: uninstall.php declares functions.
 *
 * @package ModalKit
 */

/**
 * Deleting Modal Kit before an add-on.
 */
class UninstallTest extends WP_UnitTestCase {

	/**
	 * A plugin file made for the test.
	 *
	 * @var string
	 */
	private $add_on = '';

	/**
	 * Removes the plugin file.
	 *
	 * @return void
	 */
	public function tear_down() {
		if ( '' !== $this->add_on && file_exists( $this->add_on ) ) {
			unlink( $this->add_on ); // phpcs:ignore WordPress.WP.AlternativeFunctions.unlink_unlink -- Test file.
		}

		parent::tear_down();
	}

	/**
	 * Installs a plugin with some Requires Plugins header.
	 *
	 * @param string $requires Header value.
	 * @return void
	 */
	private function install_plugin_requiring( $requires ) {
		$this->add_on = trailingslashit( WP_PLUGIN_DIR ) . 'modal-kit-uninstall-test.php';

		// phpcs:ignore WordPress.WP.AlternativeFunctions.file_system_operations_file_put_contents -- Test file.
		file_put_contents( $this->add_on, "<?php\n/**\n * Plugin Name: Uninstall test\n * Requires Plugins: {$requires}\n */\n" );
		wp_cache_delete( 'plugins', 'plugins' );
	}

	/**
	 * Whether the switch's row is in the database. Settings have registered
	 * defaults, so get_option() can't tell.
	 *
	 * @return bool
	 */
	private function switch_is_stored() {
		global $wpdb;

		return null !== $wpdb->get_var( $wpdb->prepare( "SELECT option_id FROM {$wpdb->options} WHERE option_name = %s", 'modal_kit_tools' ) );
	}

	/**
	 * Runs uninstall.php.
	 *
	 * @return void
	 */
	private function uninstall() {
		update_option( 'modal_kit_tools', array( 'deleteOnUninstall' => true ) );

		if ( ! defined( 'WP_UNINSTALL_PLUGIN' ) ) {
			define( 'WP_UNINSTALL_PLUGIN', 'modal-kit/modal-kit.php' );
		}

		include MODAL_KIT_PATH . 'uninstall.php';
	}

	/**
	 * @runInSeparateProcess
	 * @preserveGlobalState disabled
	 *
	 * @return void
	 */
	public function test_the_switch_stays_for_a_plugin_that_requires_this_one() {
		$this->install_plugin_requiring( 'woocommerce, modal-kit' );
		$this->uninstall();

		$this->assertTrue( $this->switch_is_stored(), 'It reads the switch when it is deleted.' );
		$this->assertFalse( get_option( 'modal_kit_wizard_done' ), 'Everything else still goes.' );
	}

	/**
	 * @runInSeparateProcess
	 * @preserveGlobalState disabled
	 *
	 * @return void
	 */
	public function test_the_switch_goes_when_nothing_requires_this_one() {
		$this->install_plugin_requiring( 'modal-kit-other' );
		$this->uninstall();

		$this->assertFalse( $this->switch_is_stored() );
	}

	/**
	 * @runInSeparateProcess
	 * @preserveGlobalState disabled
	 *
	 * @return void
	 */
	public function test_usage_counts_go_with_everything_else() {
		global $wpdb;

		\ModalKit\Usage::create_table();
		\ModalKit\Usage::schedule();
		$this->assertTrue( \ModalKit\Usage::record( array( '1:desktop' => array( 'shown' => 1 ) ) ) );

		$this->install_plugin_requiring( 'modal-kit-other' );
		$this->uninstall();

		$suppressed = $wpdb->suppress_errors( true );
		$this->assertNull( $wpdb->get_var( $wpdb->prepare( 'SELECT COUNT(*) FROM %i', \ModalKit\Usage::table() ) ), 'The table is gone.' );
		$wpdb->suppress_errors( $suppressed );
		$this->assertFalse( wp_next_scheduled( \ModalKit\Usage::PRUNE_HOOK ) );
	}

	/**
	 * @runInSeparateProcess
	 * @preserveGlobalState disabled
	 *
	 * @return void
	 */
	public function test_problem_checks_go_with_everything_else() {
		$modal = self::factory()->post->create( array( 'post_type' => 'mk_modal' ) );
		update_post_meta( $modal, '_modal_kit_allow_concurrent', true );
		update_post_meta( $modal, \ModalKit\Health\Checks\ThemeClash::STRONG_META, true );
		update_option( \ModalKit\Health\Runner::OPTION, array( 'checked' => time() ) );
		update_option( 'modal_kit_health_settings', array( 'hourly' => false ) );
		wp_schedule_event( time() + 60, 'hourly', \ModalKit\Health\Runner::HOOK );

		$this->install_plugin_requiring( 'modal-kit-other' );
		$this->uninstall();

		$this->assertFalse( get_option( \ModalKit\Health\Runner::OPTION ) );
		$this->assertFalse( wp_next_scheduled( \ModalKit\Health\Runner::HOOK ) );
		$this->assertNull( get_post( $modal ) );
		$this->assertSame( array(), get_post_meta( $modal ) );

		global $wpdb;
		$this->assertNull( $wpdb->get_var( $wpdb->prepare( "SELECT option_id FROM {$wpdb->options} WHERE option_name = %s", 'modal_kit_health_settings' ) ) );
	}

	/**
	 * @runInSeparateProcess
	 * @preserveGlobalState disabled
	 *
	 * @return void
	 */
	public function test_the_hourly_checks_always_stop() {
		update_option( \ModalKit\Health\Runner::OPTION, array( 'checked' => 1 ) );
		wp_schedule_event( time() + 60, 'hourly', \ModalKit\Health\Runner::HOOK );

		if ( ! defined( 'WP_UNINSTALL_PLUGIN' ) ) {
			define( 'WP_UNINSTALL_PLUGIN', 'modal-kit/modal-kit.php' );
		}
		include MODAL_KIT_PATH . 'uninstall.php';

		$this->assertFalse( wp_next_scheduled( \ModalKit\Health\Runner::HOOK ) );
		// The site's own results stay while "delete everything" is off.
		$this->assertSame( array( 'checked' => 1 ), get_option( \ModalKit\Health\Runner::OPTION ) );
	}

	/**
	 * @runInSeparateProcess
	 * @preserveGlobalState disabled
	 *
	 * @return void
	 */
	public function test_update_state_always_goes() {
		update_option( 'modal_kit_update_settings', array( 'channel' => 'beta' ) );
		update_option( 'modal_kit_auto_update', 1 );
		set_transient( 'modal_kit_update_info', 'error' );
		set_transient( 'modal_kit_just_updated', '0.0.9' );

		// Even with "delete everything" off: it's about the installed copy, not the site's work.
		if ( ! defined( 'WP_UNINSTALL_PLUGIN' ) ) {
			define( 'WP_UNINSTALL_PLUGIN', 'modal-kit/modal-kit.php' );
		}
		include MODAL_KIT_PATH . 'uninstall.php';

		$this->assertFalse( get_option( 'modal_kit_update_settings' ) );
		$this->assertFalse( get_option( 'modal_kit_auto_update' ) );
		$this->assertFalse( get_transient( 'modal_kit_update_info' ) );
		$this->assertFalse( get_transient( 'modal_kit_just_updated' ) );
	}

	/**
	 * @runInSeparateProcess
	 * @preserveGlobalState disabled
	 *
	 * @return void
	 */
	public function test_pause_milestones_widget_and_guides_go() {
		global $wpdb;

		$user = self::factory()->user->create( array( 'role' => 'administrator' ) );
		$key  = $wpdb->get_blog_prefix() . 'persisted_preferences';

		\ModalKit\Pause::pause( '', time() + HOUR_IN_SECONDS, $user );
		\ModalKit\Milestones::reach( 'first-live', 1 );
		\ModalKit\Milestones::dismiss( $user, 'first-live' );
		update_user_meta( $user, \ModalKit\Dashboard\Widget::CHOICE, 'on' );
		update_user_meta(
			$user,
			$key,
			array(
				'core'      => array( 'welcomeGuide' => false ),
				'modal-kit' => array( 'editorGuide' => true ),
			)
		);

		$this->install_plugin_requiring( 'modal-kit-other' );
		$this->uninstall();

		$this->assertFalse( wp_next_scheduled( \ModalKit\Pause::HOOK ) );
		$this->assertFalse( get_option( \ModalKit\Pause::OPTION ) );
		$this->assertFalse( get_option( \ModalKit\Milestones::OPTION ) );
		$this->assertFalse( metadata_exists( 'user', $user, \ModalKit\Milestones::USER_META ) );
		$this->assertSame( '', get_user_meta( $user, \ModalKit\Dashboard\Widget::CHOICE, true ) );
		$this->assertSame( array( 'core' => array( 'welcomeGuide' => false ) ), get_user_meta( $user, $key, true ), 'WordPress’s own preferences stay.' );
	}

	/**
	 * @runInSeparateProcess
	 * @preserveGlobalState disabled
	 *
	 * @return void
	 */
	public function test_the_resume_event_always_goes() {
		\ModalKit\Pause::pause( '', time() + HOUR_IN_SECONDS, 1 );

		if ( ! defined( 'WP_UNINSTALL_PLUGIN' ) ) {
			define( 'WP_UNINSTALL_PLUGIN', 'modal-kit/modal-kit.php' );
		}
		include MODAL_KIT_PATH . 'uninstall.php';

		$this->assertFalse( wp_next_scheduled( \ModalKit\Pause::HOOK ) );
		// The pause itself stays while "delete everything" is off.
		$this->assertTrue( \ModalKit\Pause::is_paused() );
	}
}
