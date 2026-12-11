<?php
/**
 * Modal Kit's commands in WordPress's command palette.
 *
 * @package ModalKit
 */

use ModalKit\Admin\Commands;
use ModalKit\Pause;

/**
 * @covers \ModalKit\Admin\Commands
 */
class CommandsTest extends WP_UnitTestCase {

	/**
	 * The scripts before the test.
	 *
	 * @var WP_Scripts|null
	 */
	private $scripts;

	public function set_up() {
		parent::set_up();

		$this->scripts = $GLOBALS['wp_scripts'] ?? null;
		// phpcs:ignore WordPress.WP.GlobalVariablesOverride.Prohibited -- A clean script list for each test.
		$GLOBALS['wp_scripts'] = new WP_Scripts();
		wp_default_packages( $GLOBALS['wp_scripts'] );
	}

	public function tear_down() {
		// phpcs:ignore WordPress.WP.GlobalVariablesOverride.Prohibited -- Puts the list back.
		$GLOBALS['wp_scripts'] = $this->scripts;
		set_current_screen( 'front' );
		wp_set_current_user( 0 );

		parent::tear_down();
	}

	/**
	 * The settings the script gets, or null when it isn't loaded.
	 *
	 * @return array<string, mixed>|null
	 */
	private function config() {
		if ( ! wp_script_is( Commands::HANDLE, 'enqueued' ) ) {
			return null;
		}

		$before = implode( '', (array) wp_scripts()->get_data( Commands::HANDLE, 'before' ) );
		$this->assertSame( 1, preg_match( '/window\.modalKitCommands = (.*);$/s', $before, $match ) );

		return json_decode( $match[1], true );
	}

	public function test_only_where_the_palette_is() {
		wp_set_current_user( self::factory()->user->create( array( 'role' => 'administrator' ) ) );

		Commands::enqueue();
		$this->assertNull( $this->config() );

		wp_enqueue_script( 'wp-commands' );
		Commands::enqueue();
		$this->assertNotNull( $this->config() );
	}

	public function test_each_command_is_there_only_for_people_who_may_use_it() {
		wp_enqueue_script( 'wp-commands' );

		// Nothing they may do: no script.
		wp_set_current_user( self::factory()->user->create( array( 'role' => 'subscriber' ) ) );
		Commands::enqueue();
		$this->assertNull( $this->config() );

		wp_set_current_user( self::factory()->user->create( array( 'role' => 'administrator' ) ) );
		Pause::pause( '', 0, get_current_user_id() );
		set_current_screen( 'edit-mk_modal' );
		Commands::enqueue();

		$config = $this->config();
		$this->assertSame(
			array(
				'create'   => true,
				'edit'     => true,
				'view'     => true,
				'pause'    => true,
				'settings' => true,
			),
			$config['can']
		);
		$this->assertTrue( $config['paused'] );
		$this->assertTrue( $config['modalScreen'] );
		$this->assertFalse( $config['modalEditor'] );
		$this->assertStringContainsString( 'guide=1', $config['urls']['guide'] );
	}

	public function test_an_editor_gets_no_pause_or_settings() {
		wp_enqueue_script( 'wp-commands' );
		wp_set_current_user( self::factory()->user->create( array( 'role' => 'editor' ) ) );
		Commands::enqueue();

		$this->assertSame(
			array(
				'create'   => true,
				'edit'     => true,
				'view'     => true,
				'pause'    => false,
				'settings' => false,
			),
			$this->config()['can']
		);
	}
}
