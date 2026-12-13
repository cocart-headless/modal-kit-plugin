<?php
/**
 * The Dashboard: its numbers, each person's layout, the REST routes, the
 * menu and the page data.
 *
 * @package ModalKit
 */

use ModalKit\Dashboard\Data;
use ModalKit\Dashboard\Layout;
use ModalKit\Dashboard\Page;
use ModalKit\Dashboard\Panels;
use ModalKit\Meta;
use ModalKit\PostType;
use ModalKit\Usage;

/**
 * @covers \ModalKit\Dashboard\Data
 * @covers \ModalKit\Dashboard\Layout
 * @covers \ModalKit\Dashboard\Page
 * @covers \ModalKit\Dashboard\Panels
 * @covers \ModalKit\Rest\Dashboard
 */
class DashboardTest extends WP_UnitTestCase {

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
		do_action( 'rest_api_init' );
	}

	public function tear_down() {
		global $submenu;

		$submenu = array(); // phpcs:ignore WordPress.WP.GlobalVariablesOverride.Prohibited
		wp_set_current_user( 0 );

		parent::tear_down();
	}

	/**
	 * Creates a modal.
	 *
	 * @param string               $title  Title.
	 * @param string               $status Post status.
	 * @param array<string, mixed> $meta   Meta by key.
	 * @return int
	 */
	private function modal( $title, $status = 'publish', $meta = array() ) {
		$id = self::factory()->post->create(
			array(
				'post_type'    => PostType::NAME,
				'post_status'  => $status,
				'post_title'   => $title,
				'post_content' => '<!-- wp:modal-kit/modal {"modalLayout":"drawer"} --><!-- wp:paragraph --><p>Hi</p><!-- /wp:paragraph --><!-- /wp:modal-kit/modal -->',
			)
		);

		foreach ( $meta as $key => $value ) {
			update_post_meta( $id, Meta::PREFIX . $key, $value );
		}

		return $id;
	}

	/**
	 * A day relative to today, site time.
	 *
	 * @param int $days_ago Days ago.
	 * @return string
	 */
	private function day( $days_ago ) {
		return ( new DateTimeImmutable( 'today', wp_timezone() ) )->modify( '-' . $days_ago . ' days' )->format( 'Y-m-d' );
	}

	/**
	 * Calls a route.
	 *
	 * @param string               $method Method.
	 * @param string               $path   Path.
	 * @param array<string, mixed> $body   JSON body.
	 * @return WP_REST_Response
	 */
	private function call( $method, $path, $body = null ) {
		$parts   = wp_parse_url( $path );
		$request = new WP_REST_Request( $method, $parts['path'] );

		if ( isset( $parts['query'] ) ) {
			parse_str( $parts['query'], $query );
			$request->set_query_params( $query );
		}

		if ( null !== $body ) {
			$request->set_header( 'content-type', 'application/json' );
			$request->set_body( wp_json_encode( $body ) );
		}

		return rest_do_request( $request );
	}

	public function test_summary_totals_and_the_previous_period() {
		$sale  = $this->modal( 'Autumn sale' );
		$draft = $this->modal( 'Black Friday', 'draft' );

		Usage::record(
			array(
				$sale . ':desktop' => array(
					'shown'        => 80,
					'clicks'       => 6,
					'quick_closes' => 40,
				),
				$sale . ':mobile'  => array( 'shown' => 20 ),
			),
			$this->day( 2 )
		);
		Usage::record( array( $sale . ':desktop' => array( 'shown' => 50 ) ), $this->day( 10 ) );
		Usage::record( array( $sale . ':desktop' => array( 'shown' => 40 ) ), $this->day( 40 ) );

		$week = Data::summary( '7d' );

		$this->assertSame( 7, $week['range']['days'] );
		$this->assertSame( 100, $week['totals']['shown'] );
		$this->assertSame( 6, $week['totals']['clicks'] );
		$this->assertSame( 40, $week['totals']['quickCloses'] );
		$this->assertSame( 20, $week['totals']['mobileShown'] );
		$this->assertSame( 50, $week['previous']['shown'] );
		$this->assertSame( $this->day( 40 ), $week['since'] );
		$this->assertSame( 1, $week['modals']['live'] );
		$this->assertSame( 1, $week['modals']['drafts'] );
		$this->assertSame( 150, Data::summary( '30d' )['totals']['shown'] );
		$this->assertSame( 40, Data::summary( '30d' )['previous']['shown'] );

		// Custom ranges are checked; a bad one falls back to 30 days.
		$this->assertSame( 3, Data::summary( 'custom', $this->day( 2 ), $this->day( 0 ) )['range']['days'] );
		$this->assertSame( 30, Data::summary( 'custom', 'nope', '' )['range']['days'] );

		unset( $draft );
	}

	public function test_modal_rows() {
		$quiet = $this->modal( 'Quiet one' );
		$busy  = $this->modal(
			'Busy one',
			'publish',
			array(
				'triggers' => array(
					array(
						'type'    => 'scroll',
						'percent' => 50,
					),
					array( 'type' => 'exit' ),
				),
			)
		);
		$this->modal( 'Draft one', 'draft' );

		Usage::record(
			array(
				$busy . ':desktop' => array(
					'shown'  => 10,
					'clicks' => 2,
				),
			),
			$this->day( 1 )
		);

		wp_set_current_user( self::$admin );
		$rows = Data::modals( '30d' );

		$this->assertSame( array( 'Busy one', 'Draft one', 'Quiet one' ), wp_list_pluck( $rows, 'title' ) );
		$this->assertSame( $busy, $rows[0]['id'] );
		$this->assertSame( 'live', $rows[0]['status'] );
		$this->assertSame( 10, $rows[0]['shown'] );
		$this->assertSame( 2, $rows[0]['clicks'] );
		$this->assertSame( 'Drawer · Scroll 50% +1', $rows[0]['summary'] );
		$this->assertCount( Data::TREND_DAYS, $rows[0]['trend'] );
		$this->assertSame( 10, $rows[0]['trend'][ Data::TREND_DAYS - 2 ] );
		$this->assertSame( 'draft', $rows[1]['status'] );
		$this->assertSame( 'Drawer · Click a link', $rows[2]['summary'] );
		$this->assertSame( $quiet, $rows[2]['id'] );

		// Only modals the person can edit.
		wp_set_current_user( self::$subscriber );
		$this->assertSame( array(), Data::modals( '30d' ) );
	}

	public function test_routes_need_the_dashboard_capability() {
		$this->assertSame( 401, $this->call( 'GET', '/modal-kit/v1/dashboard/summary' )->get_status() );

		wp_set_current_user( self::$subscriber );
		$this->assertSame( 403, $this->call( 'GET', '/modal-kit/v1/dashboard/modals' )->get_status() );
		$this->assertSame( 403, $this->call( 'GET', '/modal-kit/v1/dashboard/layout' )->get_status() );

		wp_set_current_user( self::$admin );
		$this->assertSame( 200, $this->call( 'GET', '/modal-kit/v1/dashboard/summary?range=7d' )->get_status() );
		$this->assertSame( 400, $this->call( 'GET', '/modal-kit/v1/dashboard/summary?range=1y' )->get_status() );
		$this->assertSame( 200, $this->call( 'GET', '/modal-kit/v1/dashboard/modals' )->get_status() );
	}

	public function test_resetting_the_layout_keeps_a_hidden_checklist_hidden() {
		wp_set_current_user( self::$admin );

		$this->call(
			'POST',
			'/modal-kit/v1/dashboard/layout',
			array(
				'layout' => array(
					'tiles'         => array( 'shown' ),
					'hideChecklist' => true,
				),
			)
		);

		$reset = $this->call( 'DELETE', '/modal-kit/v1/dashboard/layout' );
		$this->assertSame( 200, $reset->get_status() );
		$this->assertEquals( (object) array( 'hideChecklist' => true ), $reset->get_data() );

		// With nothing to keep: the default.
		$this->call( 'POST', '/modal-kit/v1/dashboard/layout', array( 'layout' => array( 'tiles' => array( 'shown' ) ) ) );
		$this->assertEquals( (object) array(), $this->call( 'DELETE', '/modal-kit/v1/dashboard/layout' )->get_data() );
		$this->assertSame( '', get_user_meta( self::$admin, Layout::META, true ) );

		wp_set_current_user( self::$subscriber );
		$this->assertSame( 403, $this->call( 'DELETE', '/modal-kit/v1/dashboard/layout' )->get_status() );
	}

	public function test_each_person_saves_their_own_layout() {
		wp_set_current_user( self::$admin );

		$this->assertEquals( (object) array(), $this->call( 'GET', '/modal-kit/v1/dashboard/layout' )->get_data() );

		$layout = array(
			'panels'        => array(
				array(
					'id'      => 'setup',
					'visible' => false,
					'column'  => 'main',
				),
				array(
					'id'      => 'modals',
					'visible' => true,
					'column'  => 'side',
				),
			),
			'tiles'         => array( 'shown', 'clicks' ),
			'hideChecklist' => true,
		);

		$saved = $this->call( 'POST', '/modal-kit/v1/dashboard/layout', array( 'layout' => $layout ) );
		$this->assertSame( 200, $saved->get_status() );
		$this->assertSame( $layout, get_user_meta( self::$admin, Layout::META, true ) );
		$this->assertEquals( (object) $layout, $this->call( 'GET', '/modal-kit/v1/dashboard/layout' )->get_data() );

		// Unknown keys and too many tiles are refused.
		$this->assertSame( 400, $this->call( 'POST', '/modal-kit/v1/dashboard/layout', array( 'layout' => array( 'colour' => 'red' ) ) )->get_status() );
		$this->assertSame( 400, $this->call( 'POST', '/modal-kit/v1/dashboard/layout', array( 'layout' => array( 'tiles' => array( 'a', 'b', 'c', 'd', 'e', 'f' ) ) ) )->get_status() );

		// Another person still has the default.
		$other = self::factory()->user->create( array( 'role' => 'administrator' ) );
		wp_set_current_user( $other );
		$this->assertEquals( (object) array(), $this->call( 'GET', '/modal-kit/v1/dashboard/layout' )->get_data() );

		// An empty layout goes back to the default.
		wp_set_current_user( self::$admin );
		$this->call( 'POST', '/modal-kit/v1/dashboard/layout', array( 'layout' => (object) array() ) );
		$this->assertSame( '', get_user_meta( self::$admin, Layout::META, true ) );
	}

	public function test_layout_sanitising() {
		$clean = Layout::sanitize(
			array(
				'panels'      => array(
					array( 'id' => 'modals' ),
					array( 'id' => 'modals' ),
					array( 'id' => 'Bad ID' ),
					'nope',
					array(
						'id'     => 'setup',
						'column' => 'left',
					),
				),
				'tiles'       => array( 'a', 'a', 'b', 'c', 'd', 'e', 'f', 'Not ok' ),
				'hideProTips' => 1,
				'other'       => 'x',
			)
		);

		$this->assertSame(
			array(
				'panels'      => array(
					array(
						'id'      => 'modals',
						'visible' => true,
						'column'  => 'main',
					),
					array(
						'id'      => 'setup',
						'visible' => true,
						'column'  => 'main',
					),
				),
				'tiles'       => array( 'a', 'b', 'c', 'd', 'e' ),
				'hideProTips' => true,
			),
			$clean
		);
	}

	public function test_panels_follow_the_saved_order() {
		$columns = Panels::arrange(
			array(
				'panels' => array(
					array(
						'id'      => 'pro-note',
						'visible' => true,
						'column'  => 'main',
					),
					array(
						'id'      => 'setup',
						'visible' => false,
						'column'  => 'side',
					),
					array(
						'id'      => 'unknown',
						'visible' => true,
						'column'  => 'side',
					),
				),
			)
		);

		$this->assertSame( array( 'summary' ), wp_list_pluck( $columns['top'], 'id' ) );
		$this->assertSame( array( 'pro-note', 'modals', 'coming-up', 'devices' ), wp_list_pluck( $columns['main'], 'id' ) );
		$this->assertSame( array( 'needs-look' ), wp_list_pluck( $columns['side'], 'id' ) );
	}

	public function test_menu_order_and_pro_pages() {
		global $submenu;

		wp_set_current_user( self::$admin );
		$parent = 'edit.php?post_type=' . PostType::NAME;

		// Pro has added Results already.
		$submenu[ $parent ] = array( // phpcs:ignore WordPress.WP.GlobalVariablesOverride.Prohibited
			array( 'Settings', 'manage_options', 'modal-kit-settings' ),
			array( 'Other plugin', 'manage_options', 'other-plugin' ),
			array( 'All Modals', 'edit_posts', $parent ),
			array( 'Results', 'edit_posts', 'modal-kit-results' ),
			array( 'Add New Modal', 'edit_posts', 'post-new.php?post_type=' . PostType::NAME ),
		);

		$page = new Page();
		$page->menu();
		$page->pro_pages();
		Page::order();

		$this->assertSame(
			array(
				Page::SLUG,
				$parent,
				'post-new.php?post_type=' . PostType::NAME,
				'modal-kit-results',
				'modal-kit-tests',
				'modal-kit-submissions',
				'other-plugin',
				'modal-kit-settings',
			),
			array_column( $submenu[ $parent ], 2 )
		);

		// Pro's own Results kept its title; the others are the previews.
		$this->assertSame( 'Results', $submenu[ $parent ][3][0] );
		$this->assertStringContainsString( 'modal-kit-menu-pro', $submenu[ $parent ][4][0] );
	}

	public function test_a_page_reached_through_admin_php_is_marked_in_the_menu() {
		global $submenu, $plugin_page, $pagenow;

		$parent = 'edit.php?post_type=' . PostType::NAME;
		$saved  = array( $plugin_page, $pagenow );

		$submenu[ $parent ] = array( // phpcs:ignore WordPress.WP.GlobalVariablesOverride.Prohibited
			array( 'Dashboard', 'edit_posts', Page::SLUG ),
			array( 'Settings', 'manage_options', 'modal-kit-settings' ),
		);

		$pagenow     = 'admin.php'; // phpcs:ignore WordPress.WP.GlobalVariablesOverride.Prohibited
		$plugin_page = Page::SLUG; // phpcs:ignore WordPress.WP.GlobalVariablesOverride.Prohibited
		$this->assertSame( Page::SLUG, Page::submenu_file( null, $parent ) );

		$plugin_page = 'modal-kit-settings'; // phpcs:ignore WordPress.WP.GlobalVariablesOverride.Prohibited
		$this->assertSame( 'modal-kit-settings', Page::submenu_file( null, $parent ) );

		// Another plugin's page, another menu, or an item WordPress already
		// marked are left alone.
		$plugin_page = 'other-plugin'; // phpcs:ignore WordPress.WP.GlobalVariablesOverride.Prohibited
		$this->assertNull( Page::submenu_file( null, $parent ) );
		$plugin_page = Page::SLUG; // phpcs:ignore WordPress.WP.GlobalVariablesOverride.Prohibited
		$this->assertNull( Page::submenu_file( null, 'tools.php' ) );
		$this->assertSame( 'chosen', Page::submenu_file( 'chosen', $parent ) );

		// Its own address already works without the filter.
		$pagenow = 'edit.php'; // phpcs:ignore WordPress.WP.GlobalVariablesOverride.Prohibited
		$this->assertNull( Page::submenu_file( null, $parent ) );

		list( $plugin_page, $pagenow ) = $saved; // phpcs:ignore WordPress.WP.GlobalVariablesOverride.Prohibited
	}

	public function test_checklist_and_listings() {
		wp_set_current_user( self::$admin );

		$data = Page::data();
		$this->assertFalse( $data['hasModals'] );
		$this->assertFalse( $data['checklist']['hidden'] );
		$this->assertSame( array( 'setup', 'style', 'create', 'trigger', 'publish' ), wp_list_pluck( $data['checklist']['steps'], 'id' ) );
		$this->assertContains( 'dashboard-note', wp_list_pluck( $data['proListings'], 'key' ) );
		$this->assertNotEmpty( $data['starters'] );

		// A draft: created, not published.
		$this->modal( 'Draft one', 'draft' );
		$steps = array_column( Page::data()['checklist']['steps'], 'done', 'id' );
		$this->assertTrue( $steps['create'] );
		$this->assertFalse( $steps['publish'] );

		// Once something is live the checklist has done its job.
		$this->modal( 'Live one' );
		$this->assertTrue( Page::data()['checklist']['hidden'] );
		$this->assertTrue( Page::data()['hasModals'] );

		// Pro tips off: no listings.
		update_option( 'modal_kit_pro', array( 'showProTips' => false ) );
		\ModalKit\Settings::flush();
		$this->assertSame( array(), Page::data()['proListings'] );
		delete_option( 'modal_kit_pro' );
		\ModalKit\Settings::flush();
	}

	public function test_view_capability_before_and_after_the_upgrade() {
		$editor = self::factory()->user->create( array( 'role' => 'author' ) );
		wp_set_current_user( $editor );

		update_option( \ModalKit\Upgrade\Runner::OPTION, '1.0.2' );
		$this->assertSame( 'edit_posts', Page::capability() );
		$this->assertTrue( Page::can_view() );

		update_option( \ModalKit\Upgrade\Runner::OPTION, '1.1.0' );
		$this->assertSame( \ModalKit\Access::VIEW, Page::capability() );
		$this->assertFalse( Page::can_view() );
	}

	public function test_add_ons_change_the_tiles_rows_and_page_data() {
		$this->modal( 'Autumn sale' );
		wp_set_current_user( self::$admin );

		$tiles = static function () {
			return array( 'shown', 'converted', 'signups', 'revenue', 'tests', 'sixth' );
		};
		$rows  = static function ( $rows, $range, $current ) {
			foreach ( $rows as $index => $row ) {
				$rows[ $index ]['range'] = $range . ':' . $current['days'];
			}

			return $rows;
		};
		$data  = static function ( $data ) {
			$data['addOn'] = true;

			return $data;
		};

		add_filter( 'modal_kit_dashboard_tiles', $tiles );
		add_filter( 'modal_kit_dashboard_modals', $rows, 10, 3 );
		add_filter( 'modal_kit_dashboard_data', $data );

		$this->assertSame( array( 'shown', 'converted', 'signups', 'revenue', 'tests' ), Panels::default_tiles(), 'At most five tiles.' );
		$this->assertSame( '7d:7', Data::modals( '7d' )[0]['range'], 'The rows filter gets the range’s days.' );
		$this->assertTrue( Page::data()['addOn'] );

		remove_filter( 'modal_kit_dashboard_tiles', $tiles );
		remove_filter( 'modal_kit_dashboard_modals', $rows, 10 );
		remove_filter( 'modal_kit_dashboard_data', $data );
	}
}
