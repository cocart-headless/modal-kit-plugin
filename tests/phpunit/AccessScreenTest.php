<?php
/**
 * Settings → Access: the roles listed, saving them, and who can change
 * Modal Kit's settings.
 *
 * @package ModalKit
 */

use ModalKit\Access;
use ModalKit\Admin\SettingsPage;
use ModalKit\Preview;
use ModalKit\Settings;
use ModalKit\Upgrade\Runner;

/**
 * @covers \ModalKit\Access
 * @covers \ModalKit\Rest\Access
 * @covers \ModalKit\Rest\Settings
 * @covers \ModalKit\Admin\SettingsPage
 */
class AccessScreenTest extends WP_UnitTestCase {

	/**
	 * A WooCommerce-like shop manager role made for the test.
	 */
	const SHOP = 'modal_kit_test_shop';

	public function set_up() {
		parent::set_up();

		add_role(
			self::SHOP,
			'Shop manager',
			array(
				'read'               => true,
				'edit_posts'         => true,
				'edit_others_posts'  => true,
				'manage_woocommerce' => true,
			)
		);

		Runner::maybe_run();
		rest_get_server();
		Settings::flush();
	}

	public function tear_down() {
		Access::remove_all();
		remove_role( self::SHOP );
		delete_option( Runner::OPTION );
		delete_option( 'modal_kit_general' );
		delete_option( 'modal_kit_tools' );
		remove_all_filters( 'modal_kit_access_roles' );
		remove_all_filters( 'option_page_capability_' . Settings::GROUP );
		remove_all_actions( 'modal_kit_access_saved' );
		Access::flush();
		Settings::flush();

		parent::tear_down();
	}

	/**
	 * Logs a new user in with a role, freshly read.
	 *
	 * @param string $role Role.
	 * @return int User.
	 */
	private function as_role( $role ) {
		$user = self::factory()->user->create( array( 'role' => $role ) );

		wp_set_current_user( 0 );
		wp_set_current_user( $user );

		return $user;
	}

	/**
	 * Reads the current user again, after their role changed.
	 *
	 * @return void
	 */
	private function reload_user() {
		$user = get_current_user_id();

		wp_set_current_user( 0 );
		wp_set_current_user( $user );
	}

	/**
	 * A REST request.
	 *
	 * @param string               $method Method.
	 * @param string               $route  Route under /modal-kit/v1.
	 * @param array<string, mixed> $body   JSON body.
	 * @return WP_REST_Response
	 */
	private function call( $method, $route, $body = array() ) {
		$request = new WP_REST_Request( $method, '/modal-kit/v1' . $route );

		if ( $body ) {
			$request->set_header( 'Content-Type', 'application/json' );
			$request->set_body( (string) wp_json_encode( $body ) );
		}

		return rest_get_server()->dispatch( $request );
	}

	/**
	 * The row for a role.
	 *
	 * @param string $name Role.
	 * @return array<string, mixed>|null
	 */
	private function row( $name ) {
		foreach ( Access::screen() as $row ) {
			if ( $name === $row['name'] ) {
				return $row;
			}
		}

		return null;
	}

	public function test_the_screen_lists_administrators_first_and_leaves_out_subscribers() {
		$names = wp_list_pluck( Access::screen(), 'name' );

		$this->assertSame( 'administrator', $names[0] );
		$this->assertContains( 'editor', $names );
		$this->assertContains( 'author', $names );
		$this->assertContains( 'contributor', $names );
		$this->assertContains( self::SHOP, $names );
		$this->assertNotContains( 'subscriber', $names );

		$admin = $this->row( 'administrator' );
		$this->assertTrue( $admin['locked'] );
		$this->assertSame( array_fill_keys( Access::all(), true ), $admin['caps'] );
		$this->assertSame( array(), (array) $admin['limits'] );
	}

	public function test_a_subscriber_given_a_capability_is_listed_and_the_filter_can_add_roles() {
		get_role( 'subscriber' )->add_cap( Access::VIEW );
		$this->assertNotNull( $this->row( 'subscriber' ) );
		get_role( 'subscriber' )->remove_cap( Access::VIEW );

		add_filter(
			'modal_kit_access_roles',
			static function ( $roles ) {
				$roles['subscriber'] = get_role( 'subscriber' );
				unset( $roles['contributor'] );
				return $roles;
			}
		);

		$this->assertNotNull( $this->row( 'subscriber' ) );
		$this->assertNull( $this->row( 'contributor' ) );
		$this->assertSame( 'administrator', Access::screen()[0]['name'] );
	}

	public function test_a_role_that_cannot_publish_posts_cannot_be_given_publishing() {
		$author = $this->row( 'author' );

		// Authors can't edit others' posts, which publishing modals needs.
		$this->assertSame( array( Access::PUBLISH => 'edit_others_posts' ), (array) $author['limits'] );
		$this->assertSame( 'edit_posts', Access::needs( Access::EDIT ) );
		$this->assertSame( 'edit_others_posts', Access::needs( Access::PUBLISH ) );
		$this->assertSame( '', Access::needs( Access::VIEW ) );

		$this->as_role( 'administrator' );
		$this->assertTrue( Access::save( array( 'author' => array( Access::EDIT, Access::PUBLISH ) ), get_current_user_id() ) );
		$this->assertFalse( get_role( 'author' )->has_cap( Access::PUBLISH ) );
		$this->assertTrue( get_role( 'author' )->has_cap( Access::EDIT ) );
	}

	public function test_saving_gives_and_takes_and_publishing_brings_editing() {
		$this->as_role( 'administrator' );
		$saved = array();
		add_action(
			'modal_kit_access_saved',
			static function ( $wanted ) use ( &$saved ) {
				$saved = $wanted;
			}
		);

		$result = Access::save(
			array(
				self::SHOP => array( Access::VIEW, Access::PUBLISH, Access::PAUSE ),
				'editor'   => array( Access::EDIT ),
			),
			get_current_user_id()
		);

		$this->assertTrue( $result );
		$shop = get_role( self::SHOP );
		$this->assertTrue( $shop->has_cap( Access::VIEW ) );
		$this->assertTrue( $shop->has_cap( Access::EDIT ) );
		$this->assertTrue( $shop->has_cap( Access::PUBLISH ) );
		$this->assertTrue( $shop->has_cap( Access::PAUSE ) );
		$this->assertFalse( $shop->has_cap( Access::SETTINGS ) );

		$editor = get_role( 'editor' );
		$this->assertFalse( $editor->has_cap( Access::VIEW ) );
		$this->assertFalse( $editor->has_cap( Access::PUBLISH ) );
		$this->assertTrue( $editor->has_cap( Access::EDIT ) );

		// Roles left out of the request are untouched.
		$this->assertTrue( get_role( 'author' )->has_cap( Access::EDIT ) );
		$this->assertSame( array( Access::VIEW, Access::PUBLISH, Access::PAUSE, Access::EDIT ), $saved[ self::SHOP ] );
	}

	public function test_administrators_always_keep_all_five() {
		$this->as_role( 'administrator' );

		$this->assertTrue( Access::save( array( 'administrator' => array() ), get_current_user_id() ) );

		foreach ( Access::all() as $cap ) {
			$this->assertTrue( get_role( 'administrator' )->has_cap( $cap ), $cap );
		}
	}

	public function test_an_unknown_role_is_refused_and_nothing_changes() {
		$this->as_role( 'administrator' );

		$result = Access::save(
			array(
				'editor'     => array(),
				'subscriber' => array( Access::VIEW ),
			),
			get_current_user_id()
		);

		$this->assertWPError( $result );
		$this->assertSame( 'modal_kit_access_role', $result->get_error_code() );
		$this->assertTrue( get_role( 'editor' )->has_cap( Access::EDIT ) );
		$this->assertFalse( get_role( 'subscriber' )->has_cap( Access::VIEW ) );
	}

	public function test_nobody_can_take_away_their_own_way_back() {
		get_role( self::SHOP )->add_cap( Access::SETTINGS );
		$user = $this->as_role( self::SHOP );

		$result = Access::save( array( self::SHOP => array( Access::VIEW ) ), $user );

		$this->assertWPError( $result );
		$this->assertSame( 'modal_kit_access_lockout', $result->get_error_code() );
		$this->assertTrue( get_role( self::SHOP )->has_cap( Access::SETTINGS ) );
		$this->assertFalse( get_role( self::SHOP )->has_cap( Access::VIEW ) );

		// Another role they don't have can lose it.
		get_role( 'editor' )->add_cap( Access::SETTINGS );
		$this->assertTrue( Access::save( array( 'editor' => array( Access::EDIT ) ), $user ) );
		$this->assertFalse( get_role( 'editor' )->has_cap( Access::SETTINGS ) );

		// An administrator can take it from any role.
		$this->assertTrue( Access::save( array( self::SHOP => array() ), self::factory()->user->create( array( 'role' => 'administrator' ) ) ) );
		$this->assertFalse( get_role( self::SHOP )->has_cap( Access::SETTINGS ) );
	}

	public function test_settings_need_change_settings_once_enforced() {
		( new SettingsPage() )->register_hooks();
		$this->assertSame( Access::SETTINGS, SettingsPage::capability() );
		// The classic screen saves through options.php.
		$this->assertSame( Access::SETTINGS, apply_filters( 'option_page_capability_' . Settings::GROUP, 'manage_options' ) );

		$this->as_role( self::SHOP );
		$this->assertFalse( SettingsPage::can_manage() );

		get_role( self::SHOP )->add_cap( Access::SETTINGS );
		$this->reload_user();
		$this->assertTrue( SettingsPage::can_manage() );
		$this->assertFalse( current_user_can( 'manage_options' ) );

		// Before the upgrade, only people who manage the site.
		delete_option( Runner::OPTION );
		$this->assertSame( 'manage_options', SettingsPage::capability() );
		$this->assertFalse( SettingsPage::can_manage() );
	}

	public function test_the_settings_page_tells_the_app_who_is_an_administrator() {
		$this->as_role( 'administrator' );
		$data = SettingsPage::data();
		$this->assertTrue( $data['canAdmin'] );
		$this->assertTrue( $data['access']['enforced'] );
		$this->assertSame( 'administrator', $data['access']['roles'][0]['name'] );

		get_role( self::SHOP )->add_cap( Access::SETTINGS );
		$this->as_role( self::SHOP );
		$this->assertFalse( SettingsPage::data()['canAdmin'] );
	}

	public function test_the_access_route() {
		$this->as_role( 'editor' );
		$this->assertSame( 403, $this->call( 'GET', '/access' )->get_status() );
		$this->assertSame( 403, $this->call( 'POST', '/access', array( 'roles' => array( 'editor' => array() ) ) )->get_status() );

		$this->as_role( 'administrator' );
		$state = $this->call( 'GET', '/access' )->get_data();
		$this->assertTrue( $state['enforced'] );
		$this->assertSame( 'administrator', $state['roles'][0]['name'] );

		$response = $this->call( 'POST', '/access', array( 'roles' => array( self::SHOP => array( Access::VIEW ) ) ) );
		$this->assertSame( 200, $response->get_status() );
		$this->assertTrue( get_role( self::SHOP )->has_cap( Access::VIEW ) );
		$shop = wp_list_filter( $response->get_data()['roles'], array( 'name' => self::SHOP ) );
		$this->assertTrue( reset( $shop )['caps'][ Access::VIEW ] );

		// Only Modal Kit's capabilities.
		$this->assertSame( 400, $this->call( 'POST', '/access', array( 'roles' => array( self::SHOP => array( 'manage_options' ) ) ) )->get_status() );
		$this->assertFalse( get_role( self::SHOP )->has_cap( 'manage_options' ) );
		$this->assertSame( 400, $this->call( 'POST', '/access', array( 'roles' => array( 'subscriber' => array() ) ) )->get_status() );
	}

	public function test_the_settings_route_is_for_settings_holders_and_only_modal_kit_settings() {
		$this->as_role( self::SHOP );
		$this->assertSame( 403, $this->call( 'GET', '/settings' )->get_status() );

		get_role( self::SHOP )->add_cap( Access::SETTINGS );
		$this->reload_user();

		$values = (array) $this->call( 'GET', '/settings' )->get_data();
		$keys   = array_keys( $values );
		$this->assertContains( 'modal_kit_general', $keys );
		$this->assertContains( 'modal_kit_tools', $keys );
		$this->assertNotContains( 'blogname', $keys );
		$this->assertSame(
			array(),
			array_filter(
				$keys,
				static function ( $key ) {
					return 0 !== strpos( $key, 'modal_kit_' );
				}
			)
		);

		// WordPress's own route stays closed to them.
		$this->assertSame( 403, rest_get_server()->dispatch( new WP_REST_Request( 'GET', '/wp/v2/settings' ) )->get_status() );

		$blogname = get_option( 'blogname' );
		$general  = (array) $values['modal_kit_general'];
		$response = $this->call(
			'POST',
			'/settings',
			array(
				'modal_kit_general' => array_merge( $general, array( 'autoOpenLimit' => 2 ) ),
				'blogname'          => 'Changed',
			)
		);

		$this->assertSame( 200, $response->get_status() );
		$this->assertSame( 2, Settings::value( 'general', 'autoOpenLimit' ) );
		$this->assertSame( $blogname, get_option( 'blogname' ) );

		// Validated against the schema.
		$this->assertSame( 400, $this->call( 'POST', '/settings', array( 'modal_kit_general' => 'nope' ) )->get_status() );

		// Null resets.
		$this->call( 'POST', '/settings', array( 'modal_kit_general' => null ) );
		// An explicit default skips the registered one, so this reads the database.
		$this->assertFalse( get_option( 'modal_kit_general', false ) );
	}

	public function test_only_administrators_change_the_uninstall_switch() {
		get_role( self::SHOP )->add_cap( Access::SETTINGS );
		$this->as_role( self::SHOP );

		$tools = (array) ( (array) $this->call( 'GET', '/settings' )->get_data() )['modal_kit_tools'];
		$this->assertFalse( $tools['deleteOnUninstall'] );

		$this->call(
			'POST',
			'/settings',
			array(
				'modal_kit_tools' => array_merge(
					$tools,
					array(
						'deleteOnUninstall' => true,
						'debug'             => true,
					)
				),
			)
		);
		Settings::flush();
		$this->assertFalse( Settings::value( 'tools', 'deleteOnUninstall' ) );
		$this->assertTrue( Settings::value( 'tools', 'debug' ) );

		$this->as_role( 'administrator' );
		$this->call( 'POST', '/settings', array( 'modal_kit_tools' => array_merge( $tools, array( 'deleteOnUninstall' => true ) ) ) );
		Settings::flush();
		$this->assertTrue( Settings::value( 'tools', 'deleteOnUninstall' ) );
	}

	public function test_previews_and_styles_follow_change_settings() {
		get_role( self::SHOP )->add_cap( Access::SETTINGS );
		$this->as_role( self::SHOP );

		$_GET[ Preview::ARG ] = '1';
		$_GET['_wpnonce']     = wp_create_nonce( Preview::NONCE );
		$this->assertTrue( Preview::is_request() );

		$this->assertSame( 200, $this->call( 'GET', '/styles' )->get_status() );

		$this->as_role( 'editor' );
		$_GET['_wpnonce'] = wp_create_nonce( Preview::NONCE );
		$this->assertFalse( Preview::is_request() );
		$this->assertSame( 403, $this->call( 'GET', '/styles' )->get_status() );

		unset( $_GET[ Preview::ARG ], $_GET['_wpnonce'] );
	}
}
