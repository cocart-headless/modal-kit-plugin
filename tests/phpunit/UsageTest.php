<?php
/**
 * Usage counts: the table, the events endpoint, its limits, the clean-up and
 * what the page is told.
 *
 * @package ModalKit
 */

use ModalKit\PostType;
use ModalKit\Render;
use ModalKit\Rest\Events;
use ModalKit\Upgrade\To_1_1_0;
use ModalKit\Usage;

/**
 * @covers \ModalKit\Usage
 * @covers \ModalKit\Rest\Events
 */
class UsageTest extends WP_UnitTestCase {

	/**
	 * A published modal.
	 *
	 * @var int
	 */
	private $modal = 0;

	public function set_up() {
		parent::set_up();

		Usage::create_table();
		$this->modal = self::factory()->post->create(
			array(
				'post_type'   => PostType::NAME,
				'post_status' => 'publish',
			)
		);

		// Each test starts with a fresh allowance.
		$_SERVER['REMOTE_ADDR'] = '203.0.113.' . wp_rand( 1, 254 );
		do_action( 'rest_api_init' );
	}

	public function tear_down() {
		remove_all_filters( 'modal_kit_usage_counter' );
		remove_all_filters( 'modal_kit_usage_settings' );
		remove_all_filters( 'modal_kit_usage_rate_limit' );
		remove_all_filters( 'modal_kit_usage_count_request' );
		delete_option( 'modal_kit_usage' );
		unset( $_GET['simply_static_page'], $_GET['modal'] );
		wp_set_current_user( 0 );

		parent::tear_down();
	}

	/**
	 * Sends events as the browser does.
	 *
	 * @param array<int, array<string, mixed>> $events Events.
	 * @param string                           $agent  User agent.
	 * @return WP_REST_Response
	 */
	private function send( $events, $agent = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36' ) {
		$request = new WP_REST_Request( 'POST', '/modal-kit/v1/events' );
		$request->set_header( 'content-type', 'application/json' );
		$request->set_header( 'user-agent', $agent );
		$request->set_body( wp_json_encode( array( 'events' => $events ) ) );

		return rest_do_request( $request );
	}

	/**
	 * Today's row for a modal and device.
	 *
	 * @param int    $modal  Modal.
	 * @param string $device Device.
	 * @return array<string, string>|null
	 */
	private function row( $modal, $device ) {
		global $wpdb;

		return $wpdb->get_row( $wpdb->prepare( 'SELECT armed, shown, clicks, quick_closes FROM %i WHERE modal_id = %d AND day = %s AND device = %s', Usage::table(), $modal, Usage::today(), $device ), ARRAY_A );
	}

	public function test_the_upgrade_creates_the_table() {
		global $wpdb;

		To_1_1_0::run();
		Usage::record( array( $this->modal . ':mobile' => array( 'shown' => 1 ) ) );

		$this->assertSame( '1', $wpdb->get_var( $wpdb->prepare( 'SELECT shown FROM %i WHERE modal_id = %d', Usage::table(), $this->modal ) ) );
	}

	public function test_events_add_to_the_days_row() {
		$events = array(
			array(
				'type'   => 'armed',
				'modal'  => $this->modal,
				'device' => 'desktop',
			),
			array(
				'type'   => 'shown',
				'modal'  => $this->modal,
				'device' => 'desktop',
			),
			array(
				'type'   => 'click',
				'modal'  => $this->modal,
				'device' => 'desktop',
			),
			array(
				'type'   => 'quick_close',
				'modal'  => $this->modal,
				'device' => 'mobile',
			),
		);

		$this->assertSame( 4, $this->send( $events )->get_data()['counted'] );
		$this->assertSame( 4, $this->send( $events )->get_data()['counted'] );

		$this->assertSame(
			array(
				'armed'        => '2',
				'shown'        => '2',
				'clicks'       => '2',
				'quick_closes' => '0',
			),
			$this->row( $this->modal, 'desktop' )
		);
		$this->assertSame( '2', $this->row( $this->modal, 'mobile' )['quick_closes'] );
	}

	public function test_only_published_modals_count() {
		$draft = self::factory()->post->create(
			array(
				'post_type'   => PostType::NAME,
				'post_status' => 'draft',
			)
		);
		$page  = self::factory()->post->create( array( 'post_type' => 'page' ) );

		$rows = Events::rows(
			array(
				array(
					'type'   => 'shown',
					'modal'  => $draft,
					'device' => 'desktop',
				),
				array(
					'type'   => 'shown',
					'modal'  => $page,
					'device' => 'desktop',
				),
				array(
					'type'   => 'opened',
					'modal'  => $this->modal,
					'device' => 'desktop',
				),
				array(
					'type'   => 'shown',
					'modal'  => $this->modal,
					'device' => 'watch',
				),
				'junk',
			)
		);

		$this->assertSame( array(), $rows );
	}

	public function test_one_request_adds_at_most_ten_of_each() {
		$events = array_fill(
			0,
			50,
			array(
				'type'   => 'shown',
				'modal'  => $this->modal,
				'device' => 'tablet',
			)
		);

		$this->assertSame( 10, $this->send( $events )->get_data()['counted'] );
		$this->assertSame( '10', $this->row( $this->modal, 'tablet' )['shown'] );
	}

	public function test_a_request_takes_at_most_fifty_events() {
		$events = array_fill(
			0,
			51,
			array(
				'type'   => 'shown',
				'modal'  => $this->modal,
				'device' => 'tablet',
			)
		);

		$this->assertSame( 400, $this->send( $events )->get_status() );
		$this->assertNull( $this->row( $this->modal, 'tablet' ) );
	}

	public function test_bots_are_not_counted() {
		$event = array(
			array(
				'type'   => 'shown',
				'modal'  => $this->modal,
				'device' => 'desktop',
			),
		);

		foreach ( array( 'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)', 'facebookexternalhit/1.1', 'curl/8.4.0', '' ) as $agent ) {
			$response = $this->send( $event, $agent );
			$this->assertSame( 0, $response->get_data()['counted'], $agent );
		}

		$this->assertNull( $this->row( $this->modal, 'desktop' ) );
		$this->assertFalse( Events::is_bot( 'Mozilla/5.0 (Linux; Android 13; CUBOT KINGKONG 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36' ), 'A phone brand is not a bot.' );
	}

	public function test_requests_are_rate_limited_per_address() {
		add_filter(
			'modal_kit_usage_rate_limit',
			static function () {
				return 2;
			}
		);
		$event = array(
			array(
				'type'   => 'shown',
				'modal'  => $this->modal,
				'device' => 'desktop',
			),
		);

		$this->assertSame( 200, $this->send( $event )->get_status() );
		$this->assertSame( 200, $this->send( $event )->get_status() );
		$this->assertSame( 429, $this->send( $event )->get_status() );

		$_SERVER['REMOTE_ADDR'] = '198.51.100.7';
		$this->assertSame( 200, $this->send( $event )->get_status(), 'Another address has its own allowance.' );
		$this->assertSame( '3', $this->row( $this->modal, 'desktop' )['shown'] );
	}

	public function test_nothing_is_counted_when_counting_is_off() {
		$event = array(
			array(
				'type'   => 'shown',
				'modal'  => $this->modal,
				'device' => 'desktop',
			),
		);

		update_option( 'modal_kit_usage', array( 'count' => false ) );
		$this->assertSame( 403, $this->send( $event )->get_status() );

		update_option( 'modal_kit_usage', array( 'count' => true ) );
		add_filter( 'modal_kit_usage_counter', '__return_false' );
		$this->assertSame( 403, $this->send( $event )->get_status(), 'An add-on that counts itself switches this one off.' );

		$this->assertNull( $this->row( $this->modal, 'desktop' ) );
	}

	public function test_the_page_is_told_where_to_send() {
		$url = rest_url( 'modal-kit/v1/events' );

		$this->assertSame( $url, Usage::endpoint() );
		$this->assertSame( $url, Render::state()['usage'] );

		$admin = self::factory()->user->create( array( 'role' => 'administrator' ) );
		wp_set_current_user( $admin );
		$this->assertSame( $url, Usage::endpoint(), 'Administrators count unless the setting leaves them out.' );

		update_option( 'modal_kit_usage', array( 'excludeAdmins' => true ) );
		$this->assertSame( '', Usage::endpoint() );

		wp_set_current_user( self::factory()->user->create( array( 'role' => 'editor' ) ) );
		$this->assertSame( $url, Usage::endpoint(), 'Only administrators are left out.' );

		$_GET['simply_static_page'] = '1';
		$this->assertSame( '', Usage::endpoint(), 'A static export has nowhere to count.' );
		unset( $_GET['simply_static_page'] );

		update_option( 'modal_kit_usage', array( 'count' => false ) );
		$this->assertSame( '', Usage::endpoint() );
	}

	public function test_old_days_are_deleted() {
		update_option( 'modal_kit_usage', array( 'months' => 3 ) );

		$today = new DateTimeImmutable( 'today', wp_timezone() );
		$kept  = $today->modify( '-3 months' )->format( 'Y-m-d' );
		$old   = $today->modify( '-3 months -1 day' )->format( 'Y-m-d' );

		Usage::record( array( $this->modal . ':desktop' => array( 'shown' => 5 ) ), $kept );
		Usage::record( array( $this->modal . ':desktop' => array( 'shown' => 7 ) ), $old );

		$this->assertSame( 1, Usage::prune() );

		global $wpdb;
		$this->assertSame( array( $kept ), $wpdb->get_col( $wpdb->prepare( 'SELECT day FROM %i', Usage::table() ) ) );
	}

	public function test_the_clean_up_is_scheduled_nightly() {
		wp_clear_scheduled_hook( Usage::PRUNE_HOOK );
		Usage::schedule();

		$this->assertSame( 'daily', wp_get_schedule( Usage::PRUNE_HOOK ) );

		Usage::deactivate();
		$this->assertFalse( wp_next_scheduled( Usage::PRUNE_HOOK ) );
	}

	public function test_the_privacy_policy_guide_gets_the_text() {
		global $wp_current_filter;

		require_once ABSPATH . 'wp-admin/includes/misc.php';
		require_once ABSPATH . 'wp-admin/includes/class-wp-privacy-policy-content.php';
		set_current_screen( 'dashboard' );

		$content = new ReflectionProperty( WP_Privacy_Policy_Content::class, 'policy_content' );
		$content->setAccessible( true );
		$content->setValue( null, array() );

		// WordPress takes policy text only while admin_init runs.
		$wp_current_filter[] = 'admin_init';
		Usage::privacy_policy();
		array_pop( $wp_current_filter );

		$this->assertStringContainsString( 'No cookies are set', (string) wp_json_encode( $content->getValue() ) );

		$content->setValue( null, array() );
		update_option( 'modal_kit_usage', array( 'count' => false ) );
		$wp_current_filter[] = 'admin_init';
		Usage::privacy_policy();
		array_pop( $wp_current_filter );
		$this->assertSame( array(), $content->getValue(), 'Not offered while the site doesn’t count.' );

		set_current_screen( 'front' );
	}

	public function test_an_add_on_that_counts_supplies_the_settings() {
		update_option( 'modal_kit_usage', array( 'count' => true ) );
		add_filter( 'modal_kit_usage_counter', '__return_false' );
		add_filter(
			'modal_kit_usage_settings',
			static function ( $settings ) {
				$settings['count']  = false;
				$settings['months'] = 3;

				return $settings;
			}
		);

		$this->assertFalse( Usage::counting(), 'The add-on’s switch decides.' );
		$this->assertSame( 3, Usage::settings()['months'] );
		$this->assertFalse( Usage::sends() );
		$this->assertSame( '', Usage::endpoint() );
	}

	public function test_the_page_sends_only_to_its_own_counter() {
		update_option( 'modal_kit_usage', array( 'count' => true ) );
		$this->assertTrue( Usage::sends() );

		add_filter( 'modal_kit_usage_counter', '__return_false' );
		$this->assertTrue( Usage::counting(), 'Counting still happens, through the add-on.' );
		$this->assertFalse( Usage::sends(), 'Pages send nothing here: the add-on carries the counts.' );
		$this->assertSame( '', Usage::endpoint() );
	}

	public function test_an_add_on_records_counts() {
		Usage::record(
			array(
				$this->modal . ':mobile' => array(
					'shown'        => 2,
					'quick_closes' => 1,
				),
			)
		);

		$row = $this->row( $this->modal, 'mobile' );
		$this->assertSame( '2', $row['shown'] );
	}
}
