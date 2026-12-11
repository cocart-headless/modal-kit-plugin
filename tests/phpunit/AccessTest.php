<?php
/**
 * Who can do what, before and after the 1.1.0 upgrade.
 *
 * @package ModalKit
 */

use ModalKit\Access;
use ModalKit\PostType;
use ModalKit\Settings;
use ModalKit\Upgrade\Runner;
use ModalKit\Upgrade\To_1_1_0;

/**
 * @covers \ModalKit\Access
 * @covers \ModalKit\Upgrade\Runner
 * @covers \ModalKit\Upgrade\To_1_1_0
 */
class AccessTest extends WP_UnitTestCase {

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
				'delete_posts'       => true,
				'manage_woocommerce' => true,
			)
		);
	}

	public function tear_down() {
		Access::remove_all();
		remove_role( self::SHOP );
		delete_option( Runner::OPTION );
		remove_all_filters( 'modal_kit_post_type_capabilities' );
		Access::flush();

		parent::tear_down();
	}

	/**
	 * Everything a user can do with modals: the post type's capabilities and
	 * the meta capabilities on their own draft, someone else's draft and a
	 * live modal.
	 *
	 * @param int $user User.
	 * @return array<string, bool>
	 */
	private function probe( $user ) {
		$admin  = self::factory()->user->create( array( 'role' => 'administrator' ) );
		$own    = self::factory()->post->create(
			array(
				'post_type'   => PostType::NAME,
				'post_status' => 'draft',
				'post_author' => $user,
			)
		);
		$others = self::factory()->post->create(
			array(
				'post_type'   => PostType::NAME,
				'post_status' => 'draft',
				'post_author' => $admin,
			)
		);
		$live   = self::factory()->post->create(
			array(
				'post_type'   => PostType::NAME,
				'post_status' => 'publish',
				'post_author' => $admin,
			)
		);
		$can    = array();

		foreach ( (array) get_post_type_object( PostType::NAME )->cap as $key => $cap ) {
			// edit_post, read_post and delete_post need a post: below.
			if ( '_post' !== substr( $key, -5 ) ) {
				$can[ 'type:' . $key ] = user_can( $user, $cap );
			}
		}

		foreach ( array( 'edit_post', 'delete_post', 'publish_post', 'read_post' ) as $cap ) {
			$can[ $cap . ':own' ]    = user_can( $user, $cap, $own );
			$can[ $cap . ':others' ] = user_can( $user, $cap, $others );
			$can[ $cap . ':live' ]   = user_can( $user, $cap, $live );
		}

		return $can;
	}

	/**
	 * Users in every role.
	 *
	 * @return array<string, int>
	 */
	private function users() {
		$users = array();

		foreach ( array( 'administrator', 'editor', 'author', 'contributor', 'subscriber', self::SHOP ) as $role ) {
			$users[ $role ] = self::factory()->user->create( array( 'role' => $role ) );
		}

		return $users;
	}

	public function test_post_type_capabilities_have_their_own_names() {
		$cap = get_post_type_object( PostType::NAME )->cap;

		$this->assertSame( 'edit_mk_modals', $cap->edit_posts );
		$this->assertSame( 'publish_mk_modals', $cap->publish_posts );
		$this->assertSame( 'create_mk_modals', $cap->create_posts );
		$this->assertSame( 'read', $cap->read );
	}

	public function test_the_upgrade_changes_nothing_anyone_can_do() {
		$users  = $this->users();
		$before = array_map( array( $this, 'probe' ), $users );

		$this->assertFalse( Access::enforced() );
		Runner::maybe_run();
		$this->assertTrue( Access::enforced() );

		$after = array_map( array( $this, 'probe' ), $users );

		$this->assertSame( $before, $after );

		// What modals always allowed: Contributors draft, Editors publish.
		$this->assertTrue( $after['contributor']['type:create_posts'] );
		$this->assertFalse( $after['contributor']['publish_post:own'] );
		$this->assertFalse( $after['author']['edit_post:live'] );
		$this->assertTrue( $after['editor']['publish_post:others'] );
		$this->assertFalse( $after['subscriber']['type:edit_posts'] );
	}

	public function test_roles_get_what_they_could_already_do() {
		Runner::maybe_run();

		$has = static function ( $role ) {
			return array_values( array_intersect( Access::all(), array_keys( array_filter( get_role( $role )->capabilities ) ) ) );
		};

		$this->assertSame( Access::all(), $has( 'administrator' ) );
		$this->assertSame( array( Access::VIEW, Access::EDIT, Access::PUBLISH ), $has( 'editor' ) );
		$this->assertSame( array( Access::EDIT ), $has( 'author' ) );
		$this->assertSame( array( Access::EDIT ), $has( 'contributor' ) );
		$this->assertSame( array(), $has( 'subscriber' ) );
		// A role that could edit others' posts kept publishing modals.
		$this->assertSame( array( Access::EDIT, Access::PUBLISH ), $has( self::SHOP ) );
	}

	public function test_taking_a_capability_away_takes_effect() {
		Runner::maybe_run();
		$users = $this->users();

		get_role( 'author' )->remove_cap( Access::EDIT );
		get_role( 'editor' )->remove_cap( Access::PUBLISH );

		$author = $this->probe( $users['author'] );
		$editor = $this->probe( $users['editor'] );

		$this->assertFalse( $author['type:create_posts'] );
		$this->assertFalse( $author['edit_post:own'] );
		// Posts are untouched.
		$this->assertTrue( user_can( $users['author'], 'edit_posts' ) );

		$this->assertTrue( $editor['edit_post:others'] );
		$this->assertFalse( $editor['edit_post:live'] );
		$this->assertFalse( $editor['publish_post:others'] );
		$this->assertTrue( user_can( $users['editor'], 'publish_posts' ) );
	}

	public function test_a_mapping_a_site_changed_needs_only_what_the_site_chose() {
		Runner::maybe_run();
		$author = self::factory()->user->create( array( 'role' => 'author' ) );

		add_filter(
			'modal_kit_post_type_capabilities',
			static function ( $caps ) {
				$caps['edit_posts'] = 'manage_modals';
				return $caps;
			}
		);

		get_role( 'author' )->remove_cap( Access::EDIT );
		$this->assertFalse( user_can( $author, 'edit_mk_modals' ) );

		get_role( 'author' )->add_cap( 'manage_modals' );
		$this->assertTrue( user_can( $author, 'edit_mk_modals' ) );
		get_role( 'author' )->remove_cap( 'manage_modals' );
	}

	public function test_the_upgrade_adds_options_and_keeps_the_old_ones() {
		update_option( 'modal_kit_general', array_merge( Settings::schema( 'general' )['default'], array( 'cooldown' => 99 ) ) );
		$general = get_option( 'modal_kit_general' );
		update_option( 'modal_kit_dashboard_settings', array( 'milestones' => false ) );
		$dashboard = get_option( 'modal_kit_dashboard_settings' );

		Runner::maybe_run();

		$this->assertSame( $general, get_option( 'modal_kit_general' ) );
		$this->assertSame( Settings::schema( 'usage' )['default'], get_option( 'modal_kit_usage' ) );
		$this->assertSame( Settings::schema( 'health_settings' )['default'], get_option( 'modal_kit_health_settings' ) );
		// An option already there is left as it was.
		$this->assertSame( $dashboard, get_option( 'modal_kit_dashboard_settings' ) );
		$this->assertFalse( $dashboard['milestones'] );
		$this->assertSame( MODAL_KIT_DB_VERSION, get_option( Runner::OPTION ) );
	}

	public function test_the_upgrade_runs_once_and_twice_changes_nothing() {
		$runs = did_action( 'modal_kit_upgrade_1_1_0' );

		Runner::maybe_run();
		Runner::maybe_run();
		$this->assertSame( $runs + 1, did_action( 'modal_kit_upgrade_1_1_0' ) );

		$roles = get_option( wp_roles()->role_key );
		To_1_1_0::run();
		$this->assertSame( $roles, get_option( wp_roles()->role_key ) );
	}

	public function test_the_new_options_are_settings() {
		$registered = get_registered_settings();

		foreach ( To_1_1_0::OPTIONS as $tab ) {
			$this->assertArrayHasKey( 'modal_kit_' . $tab, $registered );
		}

		$health = Settings::sanitize(
			'health_settings',
			array(
				'checks' => array(
					'add-on-check' => false,
					'overlap'      => 'no',
				),
			)
		);
		$this->assertSame( Settings::schema( 'health_settings' )['default']['checks'], $health['checks'] );

		$health = Settings::sanitize( 'health_settings', array( 'checks' => array( 'add-on-check' => false ) ) );
		$this->assertSame( array( 'add-on-check' => false ), $health['checks'] );
	}
}
