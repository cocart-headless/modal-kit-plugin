<?php
/**
 * Pause all: the state, resuming on time, the renderer, the route, the admin
 * bar and the banner.
 *
 * @package ModalKit
 */

use ModalKit\Meta;
use ModalKit\Pause;
use ModalKit\PostType;
use ModalKit\Render;

/**
 * @covers \ModalKit\Pause
 * @covers \ModalKit\Rest\Pause
 */
class PauseTest extends WP_UnitTestCase {

	/**
	 * Administrator.
	 *
	 * @var int
	 */
	private static $admin;

	/**
	 * Editor.
	 *
	 * @var int
	 */
	private static $editor;

	/**
	 * Subscriber.
	 *
	 * @var int
	 */
	private static $subscriber;

	public static function wpSetUpBeforeClass( WP_UnitTest_Factory $factory ) {
		self::$admin      = $factory->user->create(
			array(
				'role'         => 'administrator',
				'display_name' => 'Ana',
			)
		);
		self::$editor     = $factory->user->create( array( 'role' => 'editor' ) );
		self::$subscriber = $factory->user->create( array( 'role' => 'subscriber' ) );
	}

	public function set_up() {
		parent::set_up();

		update_option( 'timezone_string', 'UTC' );
		( new Meta() )->register();
		do_action( 'rest_api_init' );
	}

	public function tear_down() {
		unset( $_GET['modal'], $_REQUEST['_wpnonce'], $_REQUEST['_wp_http_referer'] );
		wp_clear_scheduled_hook( Pause::HOOK );
		set_current_screen( 'front' );
		wp_set_current_user( 0 );

		parent::tear_down();
	}

	/**
	 * Sends a REST request.
	 *
	 * @param string                    $method Method.
	 * @param string                    $path   Path.
	 * @param array<string, mixed>|null $body   JSON body.
	 * @return WP_REST_Response
	 */
	private function call( $method, $path, $body = null ) {
		$request = new WP_REST_Request( $method, $path );

		if ( null !== $body ) {
			$request->set_header( 'content-type', 'application/json' );
			$request->set_body( wp_json_encode( $body ) );
		}

		return rest_do_request( $request );
	}

	public function test_pausing_and_resuming_keep_a_history() {
		$this->assertFalse( Pause::is_paused() );
		$this->assertFalse( Pause::resume( self::$admin ), 'Nothing to resume.' );

		$this->assertTrue( Pause::pause( '  Checkout bug  ', 0, self::$admin ) );
		$state = Pause::raw();
		$this->assertTrue( Pause::is_paused() );
		$this->assertSame( self::$admin, $state['by'] );
		$this->assertSame( 'Checkout bug', $state['reason'] );
		$this->assertSame( 0, $state['resume_at'] );
		$this->assertFalse( wp_next_scheduled( Pause::HOOK ), 'No time, no event.' );

		$this->assertTrue( Pause::resume( self::$admin ) );
		$state = Pause::raw();
		$this->assertFalse( Pause::is_paused() );
		$this->assertSame( 0, $state['at'] );
		$this->assertSame( '', $state['reason'] );
		$this->assertSame( array( 'resume', 'pause' ), wp_list_pluck( $state['history'], 'action' ), 'Newest first.' );
		$this->assertFalse( $state['history'][0]['auto'] );

		for ( $i = 0; $i < 6; $i++ ) {
			Pause::pause( 'Round ' . $i, 0, self::$admin );
			Pause::resume( self::$admin );
		}

		$this->assertCount( Pause::HISTORY, Pause::raw()['history'] );
	}

	public function test_the_reason_is_plain_text_and_short() {
		Pause::pause( '<b>Sale</b> ' . str_repeat( 'é', 300 ), 0, self::$admin );

		$reason = Pause::raw()['reason'];
		$this->assertStringStartsWith( 'Sale é', $reason );
		$this->assertSame( Pause::REASON_LENGTH, mb_strlen( $reason ) );
	}

	public function test_a_resume_time_must_be_to_come() {
		$result = Pause::pause( '', time() - 60, self::$admin );

		$this->assertWPError( $result );
		$this->assertSame( 'modal_kit_resume_past', $result->get_error_code() );
		$this->assertFalse( Pause::is_paused() );
	}

	public function test_it_resumes_on_time() {
		$at = time() + HOUR_IN_SECONDS;

		Pause::pause( '', $at, self::$admin );
		$this->assertSame( $at, wp_next_scheduled( Pause::HOOK ) );
		$this->assertTrue( Pause::is_paused() );
		$this->assertFalse( Pause::is_paused( $at ), 'A resume time that has come counts as resumed, before cron runs.' );

		// Cron early: nothing happens.
		Pause::resume_when_due();
		$this->assertTrue( Pause::is_paused() );

		// Cron on time.
		$this->set_resume_at( time() - 5 );
		Pause::resume_when_due();
		$state = Pause::raw();
		$this->assertSame( 0, $state['at'] );
		$this->assertTrue( $state['history'][0]['auto'] );
		$this->assertSame( 0, $state['history'][0]['by'] );
		$this->assertFalse( wp_next_scheduled( Pause::HOOK ) );
	}

	public function test_admin_screens_catch_up_with_a_missed_or_lost_event() {
		$at = time() + HOUR_IN_SECONDS;

		Pause::pause( '', $at, self::$admin );

		// Turned off and on again: the event is gone, and comes back.
		Pause::deactivate();
		$this->assertFalse( wp_next_scheduled( Pause::HOOK ) );
		Pause::catch_up();
		$this->assertSame( $at, wp_next_scheduled( Pause::HOOK ) );

		// The time passed with no cron: recorded as resumed at that time.
		$due = time() - 120;
		$this->set_resume_at( $due );
		Pause::catch_up();
		$state = Pause::raw();
		$this->assertSame( 0, $state['at'] );
		$this->assertSame( $due, $state['history'][0]['at'] );
	}

	public function test_pausing_again_replaces_the_event() {
		Pause::pause( '', time() + HOUR_IN_SECONDS, self::$admin );
		Pause::pause( '', 0, self::$admin );

		$this->assertFalse( wp_next_scheduled( Pause::HOOK ) );
	}

	public function test_resume_times_offered() {
		// Friday 4 December 2026, 13:40 UTC.
		$now     = gmmktime( 13, 40, 0, 12, 4, 2026 );
		$choices = Pause::choices( $now );

		// 14:00 is under half an hour away.
		$this->assertSame(
			array( 'Today 16:00', 'Today 18:00', 'Tomorrow 09:00', 'Fri, Dec 11 09:00' ),
			wp_list_pluck( $choices, 'label' )
		);
		$this->assertSame( array( false, true, false, false ), wp_list_pluck( $choices, 'default' ), 'This evening by default.' );
		$this->assertSame( gmmktime( 18, 0, 0, 12, 4, 2026 ), $choices[1]['at'] );

		// After 18:00: the earliest is the default.
		$late = Pause::choices( gmmktime( 19, 10, 0, 12, 4, 2026 ) );
		$this->assertSame( array( 'Today 20:00', 'Today 22:00', 'Tomorrow 09:00', 'Fri, Dec 11 09:00' ), wp_list_pluck( $late, 'label' ) );
		$this->assertTrue( $late[0]['default'] );

		// In the site's time zone.
		update_option( 'timezone_string', 'America/New_York' );
		$this->assertSame( 'Today 18:00', Pause::choices( $now )[1]['label'], '08:40 in New York: 11:00, then 18:00.' );
	}

	public function test_times_read_as_people_say_them() {
		$now = gmmktime( 13, 40, 0, 12, 4, 2026 );

		$this->assertSame( 'today at 18:00', Pause::when( gmmktime( 18, 0, 0, 12, 4, 2026 ), $now ) );
		$this->assertSame( 'tomorrow at 09:00', Pause::when( gmmktime( 9, 0, 0, 12, 5, 2026 ), $now ) );
		$this->assertSame( 'yesterday at 23:30', Pause::when( gmmktime( 23, 30, 0, 12, 3, 2026 ), $now ) );
		$this->assertSame( 'Dec 11 at 09:00', Pause::when( gmmktime( 9, 0, 0, 12, 11, 2026 ), $now ) );
	}

	public function test_the_banner_sentence() {
		$state = array(
			'by'        => self::$admin,
			'at'        => time(),
			'reason'    => 'Checkout bug',
			'resume_at' => 0,
		);

		$sentence = Pause::sentence( $state );
		$this->assertStringStartsWith( 'Paused by Ana today at ', $sentence );
		$this->assertStringContainsString( 'for “Checkout bug”.', $sentence );
		$this->assertStringEndsWith( 'Modals stay off until someone resumes them.', $sentence );

		$state['reason']    = '';
		$state['by']        = 999999;
		$state['resume_at'] = time() + DAY_IN_SECONDS;
		$sentence           = Pause::sentence( $state );
		$this->assertStringStartsWith( 'Paused by someone today at ', $sentence, 'A deleted account.' );
		$this->assertStringContainsString( 'Resumes on its own tomorrow at ', $sentence );
	}

	public function test_screens_get_the_state_only_while_paused() {
		wp_set_current_user( self::$admin );
		Pause::pause( 'Sale over', time() + HOUR_IN_SECONDS, self::$admin );

		$data = Pause::data();
		$this->assertTrue( $data['paused'] );
		$this->assertSame( 'Ana', $data['by'] );
		$this->assertSame( 'Sale over', $data['reason'] );
		$this->assertNotSame( '', $data['resumes'] );
		$this->assertTrue( $data['canPause'] );
		$this->assertNotEmpty( $data['choices'] );

		// Past its resume time, before cron: shown as running.
		$this->set_resume_at( time() - 1 );
		$data = Pause::data();
		$this->assertFalse( $data['paused'] );
		$this->assertSame( '', $data['reason'] );
		$this->assertSame( '', $data['sentence'] );
		$this->assertSame( 'pause', $data['history'][0]['action'] );
	}

	public function test_paused_modals_are_not_printed_but_preview_still_works() {
		self::factory()->post->create(
			array(
				'post_type'    => PostType::NAME,
				'post_status'  => 'publish',
				'post_name'    => 'paused-sale',
				'post_content' => '<!-- wp:modal-kit/modal --><!-- wp:heading --><h2 class="wp-block-heading">Sale</h2><!-- /wp:heading --><!-- /wp:modal-kit/modal -->',
			)
		);

		$print = static function () {
			$render = new Render();
			$render->collect_links( '<a href="#modal-paused-sale">Open</a>' );
			ob_start();
			$render->print_modals();
			return (string) ob_get_clean();
		};

		$this->assertStringContainsString( 'modal-paused-sale', $print() );

		Pause::pause( '', 0, self::$admin );
		$this->assertStringNotContainsString( 'modal-paused-sale', $print(), 'Not even for links.' );

		// ?modal=preview still shows it to people who can edit.
		wp_set_current_user( self::$editor );
		$_GET['modal'] = 'preview';
		$this->assertStringContainsString( 'modal-paused-sale', $print() );

		// Not to people who can't.
		wp_set_current_user( self::$subscriber );
		$this->assertStringNotContainsString( 'modal-paused-sale', $print() );
		unset( $_GET['modal'] );

		Pause::resume( self::$admin );
		$this->assertStringContainsString( 'modal-paused-sale', $print() );
	}

	public function test_the_route_checks_who_can_pause() {
		$this->assertSame( 401, $this->call( 'GET', '/modal-kit/v1/pause' )->get_status() );

		wp_set_current_user( self::$subscriber );
		$this->assertSame( 403, $this->call( 'GET', '/modal-kit/v1/pause' )->get_status() );
		$this->assertSame( 403, $this->call( 'POST', '/modal-kit/v1/pause', array() )->get_status() );
		$this->assertSame( 403, $this->call( 'DELETE', '/modal-kit/v1/pause' )->get_status() );
		$this->assertFalse( Pause::is_paused() );

		wp_set_current_user( self::$admin );
		$this->assertSame( 200, $this->call( 'GET', '/modal-kit/v1/pause' )->get_status() );

		$paused = $this->call(
			'POST',
			'/modal-kit/v1/pause',
			array(
				'reason'   => 'Launch day',
				'resumeAt' => time() + HOUR_IN_SECONDS,
			)
		);
		$this->assertSame( 200, $paused->get_status() );
		$this->assertTrue( $paused->get_data()['paused'] );
		$this->assertSame( 'Launch day', Pause::raw()['reason'] );

		// Refused: too long, a past time, a negative time.
		$this->assertSame( 400, $this->call( 'POST', '/modal-kit/v1/pause', array( 'reason' => str_repeat( 'a', 201 ) ) )->get_status() );
		$this->assertSame( 400, $this->call( 'POST', '/modal-kit/v1/pause', array( 'resumeAt' => time() - 60 ) )->get_status() );
		$this->assertSame( 400, $this->call( 'POST', '/modal-kit/v1/pause', array( 'resumeAt' => -1 ) )->get_status() );
		$this->assertSame( 'Launch day', Pause::raw()['reason'], 'Still the first pause.' );

		$resumed = $this->call( 'DELETE', '/modal-kit/v1/pause' );
		$this->assertSame( 200, $resumed->get_status() );
		$this->assertFalse( $resumed->get_data()['paused'] );
	}

	public function test_the_admin_bar_item() {
		require_once ABSPATH . WPINC . '/class-wp-admin-bar.php';

		$node = static function () {
			$bar = new WP_Admin_Bar();
			Pause::admin_bar( $bar );
			return $bar->get_node( 'modal-kit-paused' );
		};

		wp_set_current_user( self::$admin );

		// Front end: only while paused.
		$this->assertNull( $node() );

		// wp-admin: always there, hidden while modals run.
		set_current_screen( 'dashboard' );
		$this->assertStringContainsString( 'is-off', $node()->meta['class'] );

		Pause::pause( '', 0, self::$admin );
		$this->assertSame( 'modal-kit-paused', $node()->meta['class'] );

		set_current_screen( 'front' );
		$this->assertNotNull( $node() );

		// Not for people who can't see the Dashboard.
		wp_set_current_user( self::$subscriber );
		$this->assertNull( $node() );
	}

	public function test_the_banner_on_modal_kit_screens_without_their_own() {
		$notice = static function () {
			ob_start();
			Pause::notice();
			return (string) ob_get_clean();
		};

		wp_set_current_user( self::$admin );
		set_current_screen( 'edit-' . PostType::NAME );
		$this->assertSame( '', $notice(), 'Not while modals run.' );

		Pause::pause( 'Checkout bug', 0, self::$admin );
		$html = $notice();
		$this->assertStringContainsString( 'id="modal-kit-paused-notice"', $html );
		$this->assertStringContainsString( 'Checkout bug', $html );
		$this->assertStringContainsString( 'value="modal_kit_resume"', $html );

		// The Dashboard and Settings draw their own.
		$_GET['page'] = \ModalKit\Dashboard\Page::SLUG;
		$this->assertSame( '', $notice() );
		unset( $_GET['page'] );

		// Elsewhere in wp-admin: nothing.
		set_current_screen( 'edit-post' );
		$this->assertSame( '', $notice() );
	}

	public function test_the_banner_button_needs_the_capability() {
		Pause::pause( '', 0, self::$admin );
		wp_set_current_user( self::$subscriber );
		$_REQUEST['_wpnonce'] = wp_create_nonce( 'modal_kit_resume' );

		try {
			Pause::resume_from_form();
			$this->fail( 'It should stop.' );
		} catch ( WPDieException $e ) {
			$this->assertTrue( Pause::is_paused() );
		}

		// A missing nonce stops it too.
		wp_set_current_user( self::$admin );
		unset( $_REQUEST['_wpnonce'] );

		try {
			Pause::resume_from_form();
			$this->fail( 'It should stop.' );
		} catch ( WPDieException $e ) {
			$this->assertTrue( Pause::is_paused() );
		}
	}

	/**
	 * Moves the stored resume time.
	 *
	 * @param int $time Unix time.
	 * @return void
	 */
	private function set_resume_at( $time ) {
		$state              = get_option( Pause::OPTION );
		$state['resume_at'] = $time;
		update_option( Pause::OPTION, $state );
	}
}
