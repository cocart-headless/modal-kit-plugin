<?php
/**
 * Milestones: reaching them once, and the notice each person sees.
 *
 * @package ModalKit
 */

use ModalKit\Meta;
use ModalKit\Milestones;
use ModalKit\PostType;
use ModalKit\Settings;
use ModalKit\Usage;

/**
 * @covers \ModalKit\Milestones
 */
class MilestonesTest extends WP_UnitTestCase {

	/**
	 * Administrator.
	 *
	 * @var int
	 */
	private static $admin;

	public static function wpSetUpBeforeClass( WP_UnitTest_Factory $factory ) {
		self::$admin = $factory->user->create( array( 'role' => 'administrator' ) );
	}

	public function set_up() {
		parent::set_up();

		( new Meta() )->register();
		Usage::create_table();
		Settings::flush();
		do_action( 'rest_api_init' );
		wp_set_current_user( self::$admin );
	}

	public function tear_down() {
		wp_set_current_user( 0 );

		parent::tear_down();
	}

	/**
	 * Creates a modal.
	 *
	 * @param string $title  Title.
	 * @param string $status Status.
	 * @return int
	 */
	private function modal( $title, $status = 'publish' ) {
		return self::factory()->post->create(
			array(
				'post_type'   => PostType::NAME,
				'post_status' => $status,
				'post_title'  => $title,
			)
		);
	}

	public function test_the_first_live_modal() {
		$draft = $this->modal( 'Autumn sale', 'draft' );
		$this->assertSame( array(), Milestones::reached(), 'A draft is not live.' );

		wp_publish_post( $draft );
		$reached = Milestones::reached();
		$this->assertSame( $draft, $reached['first-live']['modal'] );
		$this->assertGreaterThan( 0, $reached['first-live']['at'] );

		// Once only.
		$this->modal( 'Newsletter' );
		$this->assertSame( $draft, Milestones::reached()['first-live']['modal'] );

		$notice = Milestones::current( self::$admin );
		$this->assertSame( 'first-live', $notice['id'] );
		$this->assertSame( 'Your first modal is live', $notice['title'] );
		$this->assertStringStartsWith( 'Autumn sale is published.', $notice['text'] );
		$this->assertStringContainsString( 'modal=preview', $notice['action']['url'] );
		$this->assertFalse( $notice['pro'] );
	}

	public function test_a_site_with_a_live_modal_already_gets_no_notice() {
		$this->modal( 'Live before the update' );
		delete_option( Milestones::OPTION );

		$this->modal( 'Newsletter' );
		$this->assertSame( 0, Milestones::reached()['first-live']['at'] );
		$this->assertNull( Milestones::current( self::$admin ) );
	}

	public function test_the_views_milestone_with_its_click_rate() {
		$sale = $this->modal( 'Autumn sale' );
		$this->set_at( 'first-live', time() - 2 * Milestones::FRESH );

		Usage::record(
			array(
				$sale . ':desktop' => array(
					'shown'  => 600,
					'clicks' => 30,
				),
			),
			gmdate( 'Y-m-d', time() - DAY_IN_SECONDS )
		);
		$this->assertNull( Milestones::current( self::$admin ), '600 is not 1,000.' );

		Usage::record( array( $sale . ':mobile' => array( 'shown' => 400 ) ) );

		$notice = Milestones::current( self::$admin );
		$this->assertSame( 'views', $notice['id'] );
		$this->assertSame( 'Autumn sale passed 1,000 views', $notice['title'] );
		$this->assertSame( 'Visitors clicked one of its buttons 3.0% of the times it showed.', $notice['text'] );
		$this->assertSame( $sale, Milestones::reached()['views']['modal'] );
	}

	public function test_dismissed_old_and_turned_off_notices_are_not_shown() {
		$this->modal( 'Autumn sale' );
		$this->assertNotNull( Milestones::current( self::$admin ) );

		// Turned off in Settings → Dashboard.
		update_option( 'modal_kit_dashboard_settings', array( 'milestones' => false ) );
		$this->assertNull( Milestones::current( self::$admin ) );
		delete_option( 'modal_kit_dashboard_settings' );
		Settings::flush();

		// Over a month old.
		$this->set_at( 'first-live', time() - Milestones::FRESH - 60 );
		$this->assertNull( Milestones::current( self::$admin ) );
		$this->set_at( 'first-live', time() );

		// Dismissed by one person, still there for another.
		Milestones::dismiss( self::$admin, 'first-live' );
		$this->assertNull( Milestones::current( self::$admin ) );

		$other = self::factory()->user->create( array( 'role' => 'administrator' ) );
		wp_set_current_user( $other );
		$this->assertSame( 'first-live', Milestones::current( $other )['id'] );
	}

	public function test_a_notice_about_a_deleted_modal_is_not_shown() {
		$sale = $this->modal( 'Autumn sale' );
		wp_delete_post( $sale, true );

		$this->assertNull( Milestones::current( self::$admin ) );
	}

	public function test_add_ons_describe_their_own() {
		$this->assertTrue( Milestones::reach( 'first-signup', 0 ) );
		$this->assertFalse( Milestones::reach( 'first-signup', 0 ), 'Once.' );
		$this->assertNull( Milestones::current( self::$admin ), 'Nothing to say without the filter.' );

		$filter = static function ( $notice, $id ) {
			return 'first-signup' === $id ? array(
				'title' => 'Your first sign-up',
				'text'  => 'Someone filled in a form.',
				'tone'  => 'pro',
				'pro'   => true,
			) : $notice;
		};
		add_filter( 'modal_kit_milestone', $filter, 10, 2 );

		$notice = Milestones::current( self::$admin );
		$this->assertSame( 'Your first sign-up', $notice['title'] );
		$this->assertNull( $notice['action'] );
		$this->assertTrue( $notice['pro'] );

		remove_filter( 'modal_kit_milestone', $filter );
	}

	public function test_the_route_dismisses_for_the_current_person() {
		$this->modal( 'Autumn sale' );

		$request = new WP_REST_Request( 'DELETE', '/modal-kit/v1/dashboard/milestones/first-live' );
		$this->assertSame( 200, rest_do_request( $request )->get_status() );
		$this->assertArrayHasKey( 'first-live', get_user_meta( self::$admin, Milestones::USER_META, true ) );
		$this->assertNull( Milestones::current( self::$admin ) );

		wp_set_current_user( self::factory()->user->create( array( 'role' => 'subscriber' ) ) );
		$this->assertSame( 403, rest_do_request( $request )->get_status() );
	}

	/**
	 * Moves when a milestone was reached.
	 *
	 * @param string $id Milestone id.
	 * @param int    $at Unix time.
	 * @return void
	 */
	private function set_at( $id, $at ) {
		$reached              = Milestones::reached();
		$reached[ $id ]['at'] = $at;
		update_option( Milestones::OPTION, $reached );
	}
}
