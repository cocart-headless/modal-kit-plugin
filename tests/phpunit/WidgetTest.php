<?php
/**
 * The Modal Kit widget on the WordPress Dashboard.
 *
 * @package ModalKit
 */

use ModalKit\Dashboard\Widget;
use ModalKit\Meta;
use ModalKit\Pause;
use ModalKit\PostType;
use ModalKit\Settings;
use ModalKit\Usage;

/**
 * @covers \ModalKit\Dashboard\Widget
 */
class WidgetTest extends WP_UnitTestCase {

	/**
	 * Administrator.
	 *
	 * @var int
	 */
	private static $admin;

	/**
	 * Subscriber.
	 *
	 * @var int
	 */
	private static $subscriber;

	public static function wpSetUpBeforeClass( WP_UnitTest_Factory $factory ) {
		self::$admin      = $factory->user->create( array( 'role' => 'administrator' ) );
		self::$subscriber = $factory->user->create( array( 'role' => 'subscriber' ) );
	}

	public function set_up() {
		parent::set_up();

		( new Meta() )->register();
		Usage::create_table();
		Settings::flush();
	}

	public function tear_down() {
		global $wp_meta_boxes;

		$wp_meta_boxes = array(); // phpcs:ignore WordPress.WP.GlobalVariablesOverride.Prohibited
		Settings::flush();
		set_current_screen( 'front' );
		wp_set_current_user( 0 );

		parent::tear_down();
	}

	public function test_offered_to_people_who_can_see_the_dashboard_unless_turned_off() {
		wp_set_current_user( self::$subscriber );
		$this->assertFalse( Widget::offered() );

		wp_set_current_user( self::$admin );
		$this->assertTrue( Widget::offered() );

		require_once ABSPATH . 'wp-admin/includes/dashboard.php';
		set_current_screen( 'dashboard' );
		Widget::register();
		$this->assertArrayHasKey( Widget::ID, $GLOBALS['wp_meta_boxes']['dashboard']['normal']['core'] );

		update_option( 'modal_kit_dashboard_settings', array( 'widget' => 'off' ) );
		$this->assertFalse( Widget::offered() );
	}

	public function test_off_until_each_person_turns_it_on() {
		// Hooked in wp-admin only, where Screen Options saves.
		( new Widget() )->register_hooks();
		wp_set_current_user( self::$admin );
		$dashboard = WP_Screen::get( 'dashboard' );
		$posts     = WP_Screen::get( 'edit-post' );

		$this->assertSame( array( 'other', Widget::ID ), Widget::default_hidden( array( 'other' ), $dashboard ) );
		$this->assertSame( array( 'other' ), Widget::default_hidden( array( 'other' ), $posts ), 'Only the Dashboard.' );

		// Screen Options saved before the widget existed: still off.
		$this->assertSame( array( 'dashboard_primary', Widget::ID ), Widget::hidden( array( 'dashboard_primary' ), $dashboard ) );

		// Turned on in Screen Options: the hidden list no longer has it.
		update_user_meta( self::$admin, 'metaboxhidden_dashboard', array( 'dashboard_primary' ) );
		$this->assertSame( 'on', get_user_meta( self::$admin, Widget::CHOICE, true ) );
		$this->assertSame( array( 'dashboard_primary' ), Widget::hidden( array( 'dashboard_primary' ), $dashboard ) );

		// Turned off again.
		update_user_meta( self::$admin, 'metaboxhidden_dashboard', array( 'dashboard_primary', Widget::ID ) );
		$this->assertSame( 'off', get_user_meta( self::$admin, Widget::CHOICE, true ) );

		// Other boxes' screens don't count.
		update_user_meta( self::$admin, 'metaboxhidden_post', array() );
		$this->assertSame( 'off', get_user_meta( self::$admin, Widget::CHOICE, true ) );
	}

	public function test_the_numbers_it_shows() {
		wp_set_current_user( self::$admin );
		$sale  = self::factory()->post->create(
			array(
				'post_type'   => PostType::NAME,
				'post_status' => 'publish',
				'post_title'  => 'Autumn sale',
			)
		);
		$quiet = self::factory()->post->create(
			array(
				'post_type'   => PostType::NAME,
				'post_status' => 'publish',
				'post_title'  => 'Quiet',
			)
		);
		$day   = ( new DateTimeImmutable( 'today', wp_timezone() ) )->modify( '-2 days' )->format( 'Y-m-d' );
		Usage::record(
			array(
				$sale . ':desktop'  => array(
					'shown'  => 200,
					'clicks' => 15,
				),
				$quiet . ':desktop' => array( 'shown' => 50 ),
			),
			$day
		);

		$data = Widget::data();
		$this->assertSame( 2, $data['live'] );
		$this->assertFalse( $data['paused'] );
		$this->assertSame( 250, $data['shown'] );
		$this->assertSame( 15, $data['clicks'] );
		$this->assertSame( 'Autumn sale', $data['top']['title'] );
		$this->assertNotSame( '', $data['urls']['add'] );

		ob_start();
		Widget::render();
		$html = (string) ob_get_clean();
		$this->assertStringContainsString( '<strong>250</strong><span>shown this week</span>', $html );
		$this->assertStringContainsString( '<strong>6.0%</strong><span>click rate</span>', $html );
		$this->assertStringContainsString( 'Top this week:', $html );
		$this->assertStringContainsString( '7.5%', $html );

		Pause::pause( '', 0, self::$admin );
		ob_start();
		Widget::render();
		$this->assertStringContainsString( '<strong>0</strong><span>live · paused</span>', (string) ob_get_clean() );
	}

	public function test_add_ons_change_the_numbers() {
		wp_set_current_user( self::$admin );

		$filter = static function () {
			return array(
				array(
					'value' => '12',
					'label' => 'sign-ups',
				),
			);
		};
		add_filter( 'modal_kit_dashboard_widget_stats', $filter );

		ob_start();
		Widget::render();
		$html = (string) ob_get_clean();
		remove_filter( 'modal_kit_dashboard_widget_stats', $filter );

		$this->assertStringContainsString( '<strong>12</strong><span>sign-ups</span>', $html );
		$this->assertStringNotContainsString( 'click rate', $html );
	}

	public function test_add_ons_change_the_line_under_the_numbers() {
		wp_set_current_user( self::$admin );

		$filter = static function () {
			return array(
				'label' => 'A/B:',
				'title' => 'Autumn sale',
				'url'   => 'https://example.org/test',
				'text'  => ' · B leads',
				'rate'  => '+29%',
			);
		};
		add_filter( 'modal_kit_dashboard_widget_line', $filter );

		ob_start();
		Widget::render();
		$html = (string) ob_get_clean();
		remove_filter( 'modal_kit_dashboard_widget_line', $filter );

		$this->assertStringContainsString( '<p class="modal-kit-widget__line">A/B: <a href="https://example.org/test">Autumn sale</a> · B leads <span class="modal-kit-widget__rate">+29%</span></p>', $html );

		add_filter( 'modal_kit_dashboard_widget_line', '__return_null' );
		ob_start();
		Widget::render();
		$html = (string) ob_get_clean();
		remove_filter( 'modal_kit_dashboard_widget_line', '__return_null' );

		$this->assertStringNotContainsString( 'modal-kit-widget__line"', $html );
	}
}
