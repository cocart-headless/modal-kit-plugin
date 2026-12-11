<?php
/**
 * Needs a look: each check's run, fix and undo, the runner that stores
 * them, Coming up's schedule, Where they're seen, and their REST routes.
 *
 * @package ModalKit
 */

use ModalKit\Dashboard\Data;
use ModalKit\Health\Checks\BrokenLink;
use ModalKit\Health\Checks\Overlap;
use ModalKit\Health\Checks\ThemeClash;
use ModalKit\Health\Checks\TriggerNeverFires;
use ModalKit\Health\Overlaps;
use ModalKit\Health\Runner;
use ModalKit\Meta;
use ModalKit\PostType;
use ModalKit\Render;
use ModalKit\Settings;
use ModalKit\Usage;

/**
 * @covers \ModalKit\Health\Runner
 * @covers \ModalKit\Health\Overlaps
 * @covers \ModalKit\Health\Checks\TriggerNeverFires
 * @covers \ModalKit\Health\Checks\Overlap
 * @covers \ModalKit\Health\Checks\BrokenLink
 * @covers \ModalKit\Health\Checks\ThemeClash
 * @covers \ModalKit\Rest\Health
 * @covers \ModalKit\Rest\Dashboard
 */
class HealthTest extends WP_UnitTestCase {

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
		self::$admin      = $factory->user->create( array( 'role' => 'administrator' ) );
		self::$editor     = $factory->user->create( array( 'role' => 'editor' ) );
		self::$subscriber = $factory->user->create( array( 'role' => 'subscriber' ) );
	}

	public function set_up() {
		parent::set_up();

		( new Meta() )->register();
		Usage::create_table();
		delete_option( Runner::OPTION );
		delete_option( Settings::PREFIX . 'health_settings' );
		Settings::flush();
		do_action( 'rest_api_init' );
	}

	public function tear_down() {
		remove_all_filters( 'pre_http_request' );
		remove_all_filters( 'modal_kit_health_checks' );
		delete_option( Runner::OPTION );
		wp_set_current_user( 0 );

		parent::tear_down();
	}

	/**
	 * Creates a modal.
	 *
	 * @param string               $title  Title.
	 * @param array<string, mixed> $attrs  Modal block attributes.
	 * @param array<string, mixed> $meta   Meta by key.
	 * @param string               $status Post status.
	 * @param string               $inner  Inner blocks.
	 * @return int
	 */
	private function modal( $title, $attrs = array(), $meta = array(), $status = 'publish', $inner = '' ) {
		$inner = '' !== $inner ? $inner : '<!-- wp:paragraph --><p>Hi</p><!-- /wp:paragraph -->';
		$id    = self::factory()->post->create(
			array(
				'post_type'    => PostType::NAME,
				'post_status'  => $status,
				'post_title'   => $title,
				'post_date'    => gmdate( 'Y-m-d H:i:s', time() - 30 * DAY_IN_SECONDS ),
				'post_content' => '<!-- wp:modal-kit/modal ' . wp_json_encode( (object) $attrs ) . ' -->' . $inner . '<!-- /wp:modal-kit/modal -->',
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

	/**
	 * A modal whose scroll trigger waited 60 times without opening.
	 *
	 * @return int
	 */
	private function silent_modal() {
		$id = $this->modal(
			'Welcome offer',
			array(),
			array(
				'triggers' => array(
					array(
						'type'    => 'scroll',
						'percent' => 50,
					),
				),
			)
		);

		// Counted from before the window.
		update_post_meta( $id, TriggerNeverFires::SINCE_META, $this->day( 30 ) );
		Usage::record( array( $id . ':desktop' => array( 'armed' => 40 ) ), $this->day( 2 ) );
		Usage::record( array( $id . ':mobile' => array( 'armed' => 20 ) ), $this->day( 3 ) );

		return $id;
	}

	/**
	 * Only the given checks run.
	 *
	 * @param string[] $ids Check ids.
	 */
	private function only( array $ids ) {
		$checks = array();

		foreach ( $ids as $id ) {
			$checks[ $id ] = true;
		}

		foreach ( array( TriggerNeverFires::ID, Overlap::ID, BrokenLink::ID, ThemeClash::ID ) as $id ) {
			$checks[ $id ] = isset( $checks[ $id ] );
		}

		update_option(
			Settings::PREFIX . 'health_settings',
			array(
				'hourly' => true,
				'checks' => $checks,
			)
		);
		Settings::flush();
	}

	public function test_a_trigger_that_never_fires() {
		$id = $this->silent_modal();

		$found = ( new TriggerNeverFires() )->run();

		$this->assertCount( 1, $found );
		$this->assertSame( (string) $id, $found[0]['key'] );
		$this->assertSame( 'error', $found[0]['severity'] );
		$this->assertSame( 60, $found[0]['data']['armed'] );
		$this->assertSame( 'Scroll 50%', $found[0]['data']['trigger'] );

		$shown = ( new TriggerNeverFires() )->present(
			array(
				'modal' => $id,
				'data'  => $found[0]['data'],
			)
		);
		$this->assertSame( 'Welcome offer never opens', $shown['title'] );
		$this->assertStringContainsString( 'Scroll 50%', $shown['text'] );
		$this->assertSame( array( 'fix', 'link' ), wp_list_pluck( $shown['actions'], 'type' ) );
	}

	public function test_a_trigger_is_left_alone_when_it_opened_or_waited_too_little() {
		$opened = $this->silent_modal();
		Usage::record( array( $opened . ':desktop' => array( 'shown' => 1 ) ), $this->day( 1 ) );

		$quiet = $this->modal( 'Quiet', array(), array( 'triggers' => array( array( 'type' => 'exit' ) ) ) );
		update_post_meta( $quiet, TriggerNeverFires::SINCE_META, $this->day( 30 ) );
		Usage::record( array( $quiet . ':desktop' => array( 'armed' => 49 ) ), $this->day( 1 ) );

		// Waited long ago, outside the 14 days.
		$old = $this->modal( 'Old', array(), array( 'triggers' => array( array( 'type' => 'exit' ) ) ) );
		update_post_meta( $old, TriggerNeverFires::SINCE_META, $this->day( 30 ) );
		Usage::record( array( $old . ':desktop' => array( 'armed' => 90 ) ), $this->day( 20 ) );

		$this->assertSame( array(), ( new TriggerNeverFires() )->run() );
	}

	public function test_changing_the_triggers_starts_the_count_again() {
		$id = $this->silent_modal();

		// The plugin's hook notes the day the triggers changed.
		update_post_meta( $id, Meta::PREFIX . 'triggers', array( array( 'type' => 'exit' ) ) );

		$this->assertSame( Usage::today(), get_post_meta( $id, TriggerNeverFires::SINCE_META, true ) );
		$this->assertSame( array(), ( new TriggerNeverFires() )->run() );
	}

	public function test_nothing_is_flagged_while_counting_is_off() {
		$this->silent_modal();
		update_option( Settings::PREFIX . 'usage', array( 'count' => false ) );
		Settings::flush();

		$this->assertSame( array(), ( new TriggerNeverFires() )->run() );

		delete_option( Settings::PREFIX . 'usage' );
		Settings::flush();
	}

	public function test_the_trigger_fix_and_its_undo() {
		$id      = $this->silent_modal();
		$check   = new TriggerNeverFires();
		$problem = array( 'modal' => $id );
		$before  = get_post_meta( $id, Meta::PREFIX . 'triggers', true );

		$undo = $check->fix( $problem );

		$this->assertSame(
			array(
				array(
					'type'  => 'load',
					'delay' => 5,
				),
			),
			get_post_meta( $id, Meta::PREFIX . 'triggers', true )
		);
		$this->assertSame( 'Welcome offer now opens 5 seconds after the page loads.', $check->fixed_text( $problem ) );

		$this->assertTrue( $check->undo( $problem, $undo ) );
		$this->assertSame( $before, get_post_meta( $id, Meta::PREFIX . 'triggers', true ) );
		// Counted from where it was, so the problem is still found.
		$this->assertSame( $this->day( 30 ), get_post_meta( $id, TriggerNeverFires::SINCE_META, true ) );
		$this->assertCount( 1, $check->run() );
	}

	public function test_the_runner_keeps_when_a_problem_was_first_found() {
		$this->only( array( TriggerNeverFires::ID ) );
		$id = $this->silent_modal();

		$state = Runner::run( true );
		$this->assertCount( 1, $state['problems'] );
		$this->assertSame( 'trigger-never-fires:' . $id, $state['problems'][0]['id'] );

		$first                          = $state['problems'][0]['since'];
		$stored                         = get_option( Runner::OPTION );
		$stored['problems'][0]['since'] = $first - 500;
		update_option( Runner::OPTION, $stored );

		$state = Runner::run( true );
		$this->assertSame( $first - 500, $state['problems'][0]['since'] );
	}

	public function test_a_check_that_is_switched_off_stops_showing() {
		$this->silent_modal();
		Runner::run( true );
		wp_set_current_user( self::$admin );
		$this->assertCount( 1, Runner::for_dashboard()['problems'] );

		$this->only( array( Overlap::ID ) );

		$this->assertCount( 0, Runner::for_dashboard()['problems'] );
		$this->assertCount( 0, Runner::run( true )['problems'] );
	}

	public function test_a_failing_check_keeps_its_last_results() {
		$this->only( array( TriggerNeverFires::ID ) );
		$this->silent_modal();
		Runner::run( true );

		add_filter(
			'modal_kit_health_checks',
			static function () {
				return array(
					new class() implements \ModalKit\Health\Check {
						public function id() {
							return 'trigger-never-fires';
						}

						public function label() {
							return 'Failing';
						}

						public function interval() {
							return 'hourly';
						}

						public function run() {
							throw new RuntimeException( 'Down' );
						}

						public function present( array $problem ) {
							return array();
						}

						public function fix( array $problem ) {
							return array();
						}

						public function undo( array $problem, array $undo ) {
							return true;
						}

						public function fixed_text( array $problem ) {
							return '';
						}
					},
				);
			}
		);

		$state = Runner::run( true );

		$this->assertCount( 1, $state['problems'] );
	}

	public function test_daily_checks_run_once_a_day() {
		$asked = 0;
		add_filter(
			'pre_http_request',
			static function () use ( &$asked ) {
				++$asked;

				return array(
					'headers'  => array(),
					'body'     => '',
					'response' => array( 'code' => 404 ),
					'cookies'  => array(),
				);
			}
		);
		$this->only( array( BrokenLink::ID ) );
		$this->modal( 'Store tour', array(), array(), 'publish', '<!-- wp:paragraph --><p><a href="/visit-2024">Book a visit</a></p><!-- /wp:paragraph -->' );

		$this->assertCount( 1, Runner::run( false )['problems'] );
		$this->assertSame( 1, $asked );

		// The next hourly run keeps the result without asking again.
		$this->assertCount( 1, Runner::run( false )['problems'] );
		$this->assertSame( 1, $asked );

		// Check now asks again.
		Runner::run( true );
		$this->assertSame( 2, $asked );
	}

	public function test_ignore_hides_a_problem_until_it_goes_away() {
		$this->only( array( TriggerNeverFires::ID ) );
		$id = $this->silent_modal();
		Runner::run( true );
		wp_set_current_user( self::$admin );

		$result = Runner::ignore( 'trigger-never-fires:' . $id );

		$this->assertSame( array(), $result['problems'] );
		$this->assertSame( array(), Runner::run( true )['problems'] );

		// Gone for a run, then back: shown again.
		Usage::record( array( $id . ':desktop' => array( 'shown' => 1 ) ), $this->day( 1 ) );
		Runner::run( true );
		global $wpdb;
		$wpdb->query( $wpdb->prepare( 'DELETE FROM %i WHERE modal_id = %d AND shown > 0', Usage::table(), $id ) ); // phpcs:ignore WordPress.DB.DirectDatabaseQuery

		$this->assertCount( 1, Runner::run( true )['problems'] );
	}

	public function test_fix_and_undo_through_the_runner() {
		$this->only( array( TriggerNeverFires::ID ) );
		$id         = $this->silent_modal();
		$problem_id = 'trigger-never-fires:' . $id;
		Runner::run( true );
		wp_set_current_user( self::$admin );

		$after = Runner::fix( $problem_id );

		$this->assertSame( array(), $after['problems'] );
		$this->assertCount( 1, $after['fixed'] );
		$this->assertTrue( $after['fixed'][0]['canUndo'] );
		$this->assertSame( 1, $after['fixedThisMonth'] );
		$this->assertSame( 'load', get_post_meta( $id, Meta::PREFIX . 'triggers', true )[0]['type'] );

		$after = Runner::undo( $problem_id );

		$this->assertCount( 1, $after['problems'] );
		$this->assertSame( array(), $after['fixed'] );
		$this->assertSame( 'scroll', get_post_meta( $id, Meta::PREFIX . 'triggers', true )[0]['type'] );

		// Gone from the list: a second fix or undo has nothing to work on.
		Runner::fix( $problem_id );
		$this->assertSame( 404, Runner::fix( $problem_id )->get_error_data()['status'] );
	}

	public function test_a_fix_can_be_undone_for_a_day() {
		$this->only( array( TriggerNeverFires::ID ) );
		$id         = $this->silent_modal();
		$problem_id = 'trigger-never-fires:' . $id;
		Runner::run( true );
		wp_set_current_user( self::$admin );
		Runner::fix( $problem_id );

		$stored                               = get_option( Runner::OPTION );
		$stored['fixed'][ $problem_id ]['at'] = time() - DAY_IN_SECONDS - 60;
		update_option( Runner::OPTION, $stored );

		$result = Runner::undo( $problem_id );

		$this->assertWPError( $result );
		$this->assertSame( 410, $result->get_error_data()['status'] );
		$this->assertFalse( Runner::for_dashboard()['fixed'][0]['canUndo'] );
		$this->assertSame( 'load', get_post_meta( $id, Meta::PREFIX . 'triggers', true )[0]['type'] );
	}

	public function test_someone_who_cant_edit_the_modal_cant_fix_it() {
		$this->only( array( TriggerNeverFires::ID ) );
		$id = $this->silent_modal();
		Runner::run( true );

		$author = self::factory()->user->create( array( 'role' => 'author' ) );
		wp_set_current_user( $author );
		$this->assertFalse( Runner::can_act( array( 'modal' => $id ) ) );

		wp_set_current_user( self::$editor );
		$this->assertTrue( Runner::can_act( array( 'modal' => $id ) ) );

		// The link is still offered to someone who can only look.
		add_filter(
			'map_meta_cap',
			static function ( $caps, $cap ) {
				return 'edit_post' === $cap ? array( 'do_not_allow' ) : $caps;
			},
			10,
			2
		);
		$actions = Runner::for_dashboard()['problems'][0]['actions'];
		remove_all_filters( 'map_meta_cap' );

		$this->assertSame( array( 'link' ), wp_list_pluck( $actions, 'type' ) );
	}

	public function test_errors_come_first() {
		$this->only( array( TriggerNeverFires::ID, ThemeClash::ID ) );
		$styled = $this->modal( 'Autumn sale', array( 'className' => 'is-style-harbor' ) );
		ThemeClash::report( $styled, true );
		$this->silent_modal();
		Runner::run( true );
		wp_set_current_user( self::$admin );

		$this->assertSame(
			array( 'error', 'warning' ),
			wp_list_pluck( Runner::for_dashboard()['problems'], 'severity' )
		);
	}

	public function test_overlapping_modals() {
		$sale    = $this->modal( 'Autumn sale', array(), array( 'triggers' => array( array( 'type' => 'load' ) ) ) );
		$welcome = $this->modal( 'Welcome offer', array(), array( 'triggers' => array( array( 'type' => 'exit' ) ) ) );
		// Opens only from links, so it never competes.
		$this->modal( 'Size guide' );

		$found = ( new Overlap() )->run();

		$this->assertCount( 1, $found );
		$this->assertSame( min( $sale, $welcome ) . '-' . max( $sale, $welcome ), $found[0]['key'] );
		$this->assertSame( 'on every page', $found[0]['data']['where'] );
		$this->assertSame( 0, $found[0]['data']['allow'] );

		$shown = ( new Overlap() )->present( $found[0] + array( 'modal' => $sale ) );
		$this->assertSame( 'Two modals open by themselves on every page', $shown['title'] );
		$this->assertStringContainsString( 'only 1 modal opens by itself per page', $shown['text'] );
		// Neither can share the page, so there's no fix to offer.
		$this->assertSame( array( 'link' ), wp_list_pluck( $shown['actions'], 'type' ) );

		// A higher limit fits both.
		update_option( Settings::PREFIX . 'general', array( 'autoOpenLimit' => 2 ) );
		Settings::flush();
		$this->assertSame( array(), ( new Overlap() )->run() );
		update_option( Settings::PREFIX . 'general', array( 'autoOpenLimit' => 0 ) );
		Settings::flush();
		$this->assertSame( array(), ( new Overlap() )->run() );
		delete_option( Settings::PREFIX . 'general' );
		Settings::flush();
	}

	public function test_overlaps_follow_pages_and_devices() {
		$front = self::factory()->post->create(
			array(
				'post_type'  => 'page',
				'post_title' => 'Home',
			)
		);
		update_option( 'show_on_front', 'page' );
		update_option( 'page_on_front', $front );

		$home_only = array(
			'showOn' => array(
				'mode'    => 'include',
				'include' => array( 'post:' . $front ),
			),
		);
		$sale      = $this->modal( 'Autumn sale', array(), array( 'triggers' => array( array( 'type' => 'load' ) ) ) );
		$hours     = $this->modal(
			'Holiday hours',
			array( 'modalLayout' => 'bar' ),
			array(
				'triggers' => array( array( 'type' => 'load' ) ),
				'rules'    => $home_only,
			)
		);
		// Phones only, while the sale shows everywhere: they still meet there.
		$this->modal(
			'Phone offer',
			array(),
			array(
				'triggers' => array( array( 'type' => 'load' ) ),
				'rules'    => array(
					'showOn'  => array(
						'mode'    => 'include',
						'include' => array( '/shop/*' ),
					),
					'devices' => array( 'mobile' ),
				),
			)
		);

		$found = Overlaps::conflicts( array_map( array( Overlaps::class, 'facts' ), array_map( 'get_post', \ModalKit\Admin\ModalList::ids_for_view( 'active' ) ) ) );

		$this->assertCount( 2, $found );
		$this->assertSame( array( 'on the homepage', 'under /shop/' ), wp_list_pluck( $found, 'where' ) );
		$this->assertSame( array( min( $sale, $hours ), max( $sale, $hours ) ), $found[0]['modals'] );

		update_option( 'show_on_front', 'posts' );
		delete_option( 'page_on_front' );
	}

	public function test_letting_a_bar_show_alongside() {
		$sale  = $this->modal( 'Autumn sale', array(), array( 'triggers' => array( array( 'type' => 'load' ) ) ) );
		$hours = $this->modal( 'Holiday hours', array( 'modalLayout' => 'bar' ), array( 'triggers' => array( array( 'type' => 'load' ) ) ) );

		$found = ( new Overlap() )->run();
		$this->assertSame( $hours, $found[0]['data']['allow'] );

		$problem = $found[0] + array( 'modal' => $sale );
		$shown   = ( new Overlap() )->present( $problem );
		$this->assertSame( 'Let Holiday hours show too', $shown['actions'][0]['label'] );
		$this->assertNotSame( '', $shown['note'] );

		wp_set_current_user( self::$admin );
		$undo = ( new Overlap() )->fix( $problem );

		$this->assertTrue( (bool) Meta::get( $hours, 'allow_concurrent' ) );
		$this->assertSame( array(), ( new Overlap() )->run() );

		( new Overlap() )->undo( $problem, $undo );

		$this->assertFalse( (bool) Meta::get( $hours, 'allow_concurrent' ) );
		$this->assertCount( 1, ( new Overlap() )->run() );
	}

	public function test_a_modal_that_covers_the_page_never_shows_alongside() {
		$sale = $this->modal( 'Autumn sale', array(), array( 'allow_concurrent' => true ) );
		$bar  = $this->modal( 'Holiday hours', array( 'modalLayout' => 'bar' ), array( 'allow_concurrent' => true ) );

		$this->assertFalse( Overlaps::facts( get_post( $sale ) )['concurrent'] );
		$this->assertTrue( Overlaps::facts( get_post( $bar ) )['concurrent'] );

		$context = static function ( $id ) {
			$processor = new WP_HTML_Tag_Processor( Render::dialog( get_post( $id ) ) );
			$processor->next_tag( array( 'tag_name' => 'dialog' ) );

			return json_decode( (string) $processor->get_attribute( 'data-wp-context' ), true );
		};

		$this->assertFalse( $context( $sale )['config']['concurrent'] ?? $context( $sale )['concurrent'] );
		$this->assertTrue( $context( $bar )['config']['concurrent'] ?? $context( $bar )['concurrent'] );
	}

	public function test_broken_links() {
		$requested = array();
		add_filter(
			'pre_http_request',
			static function ( $pre, $args, $url ) use ( &$requested ) {
				$requested[] = array( $args['method'], $url );
				$code        = false !== strpos( $url, 'visit-2024' ) ? 404 : 200;

				return array(
					'headers'  => array(),
					'body'     => '',
					'response' => array( 'code' => $code ),
					'cookies'  => array(),
				);
			},
			10,
			3
		);

		$links = BrokenLink::internal_links(
			'<a href="/visit-2024#top">Book</a> <a href="' . home_url( '/about/' ) . '">About</a>'
			. ' <a href="#modal-hours">Hours</a> <a href="/?modal=sale">Sale</a> <a href="mailto:a@example.com">Mail</a>'
			. ' <a href="https://example.net/elsewhere">Away</a> <a href="/wp-admin/">Admin</a> <a href="/visit-2024">Again</a>'
		);

		$this->assertSame( array( home_url( '/visit-2024' ), home_url( '/about/' ) ), $links );

		$id    = $this->modal( 'Store tour', array(), array(), 'publish', '<!-- wp:paragraph --><p><a href="/visit-2024">Book a visit</a> <a href="/about/">About</a></p><!-- /wp:paragraph -->' );
		$found = ( new BrokenLink() )->run();

		$this->assertCount( 1, $found );
		$this->assertSame( $id, $found[0]['modal'] );
		$this->assertSame( home_url( '/visit-2024' ), $found[0]['data']['url'] );
		$this->assertSame( 'HEAD', $requested[0][0] );

		$shown = ( new BrokenLink() )->present( $found[0] );
		$this->assertSame( array( 'link', 'ignore' ), wp_list_pluck( $shown['actions'], 'type' ) );
		$this->assertWPError( ( new BrokenLink() )->fix( $found[0] ) );
	}

	public function test_a_server_that_refuses_head_is_asked_with_get() {
		$methods = array();
		add_filter(
			'pre_http_request',
			static function ( $pre, $args ) use ( &$methods ) {
				$methods[] = $args['method'];

				return array(
					'headers'  => array(),
					'body'     => '',
					'response' => array( 'code' => 'HEAD' === $args['method'] ? 405 : 410 ),
					'cookies'  => array(),
				);
			},
			10,
			2
		);

		$this->assertTrue( BrokenLink::missing( home_url( '/gone/' ) ) );
		$this->assertSame( array( 'HEAD', 'GET' ), $methods );
	}

	public function test_an_unreachable_site_is_not_a_broken_link() {
		add_filter(
			'pre_http_request',
			static function () {
				return new WP_Error( 'http_request_failed', 'Timed out' );
			}
		);

		$this->assertNull( BrokenLink::missing( home_url( '/about/' ) ) );
	}

	public function test_at_most_twenty_five_links_are_asked_per_run() {
		$asked = 0;
		add_filter(
			'pre_http_request',
			static function () use ( &$asked ) {
				++$asked;

				return array(
					'headers'  => array(),
					'body'     => '',
					'response' => array( 'code' => 200 ),
					'cookies'  => array(),
				);
			}
		);

		$links = '';
		for ( $i = 0; $i < 40; $i++ ) {
			$links .= '<a href="/page-' . $i . '/">Page</a>';
		}
		$this->modal( 'Links', array(), array(), 'publish', '<!-- wp:html -->' . $links . '<!-- /wp:html -->' );

		( new BrokenLink() )->run();

		$this->assertSame( BrokenLink::MAX_LINKS, $asked );
	}

	public function test_a_theme_that_restyles_the_buttons() {
		$styled = $this->modal( 'Autumn sale', array( 'className' => 'is-style-harbor' ) );
		$plain  = $this->modal( 'Theme native' );
		ThemeClash::report( $styled, true );
		ThemeClash::report( $plain, true );

		$check = new ThemeClash();
		$found = $check->run();

		// Theme-native modals use the theme's buttons on purpose.
		$this->assertSame( array( $styled ), wp_list_pluck( $found, 'modal' ) );

		$problem = $found[0];
		$shown   = $check->present( $problem );
		$this->assertSame( 'Checked when you preview a modal.', $shown['note'] );
		$this->assertStringContainsString( 'modal=preview', $shown['actions'][1]['url'] );

		$undo = $check->fix( $problem );
		$this->assertTrue( (bool) get_post_meta( $styled, ThemeClash::STRONG_META, true ) );
		$this->assertSame( array(), $check->run() );
		$this->assertStringContainsString( 'mk-style--strong-buttons', Render::dialog( get_post( $styled ) ) );

		$check->undo( $problem, $undo );
		$this->assertSame( '', get_post_meta( $styled, ThemeClash::STRONG_META, true ) );
		$this->assertStringNotContainsString( 'mk-style--strong-buttons', Render::dialog( get_post( $styled ) ) );

		// A later preview that matches clears it.
		ThemeClash::report( $styled, false );
		$this->assertSame( array(), $check->run() );
	}

	public function test_the_page_is_told_where_to_report_only_for_dashboard_users() {
		$this->assertNull( Runner::clash_report() );

		wp_set_current_user( self::$subscriber );
		$this->assertNull( Runner::clash_report() );

		wp_set_current_user( self::$admin );
		$report = Runner::clash_report();
		$this->assertSame( rest_url( 'modal-kit/v1/health/report' ), $report['url'] );

		$this->only( array( TriggerNeverFires::ID ) );
		$this->assertNull( Runner::clash_report() );
	}

	public function test_hourly_runs_follow_the_setting() {
		wp_clear_scheduled_hook( Runner::HOOK );
		Runner::schedule();
		$this->assertNotFalse( wp_next_scheduled( Runner::HOOK ) );

		update_option(
			Settings::PREFIX . 'health_settings',
			array(
				'hourly' => false,
				'checks' => array(),
			)
		);
		Runner::reschedule();
		$this->assertFalse( wp_next_scheduled( Runner::HOOK ) );

		update_option(
			Settings::PREFIX . 'health_settings',
			array(
				'hourly' => true,
				'checks' => array(),
			)
		);
		Runner::reschedule();
		$this->assertNotFalse( wp_next_scheduled( Runner::HOOK ) );

		Runner::deactivate();
		$this->assertFalse( wp_next_scheduled( Runner::HOOK ) );
	}

	public function test_modals_going_live_soon() {
		$soon = $this->modal(
			'Holiday hours',
			array(),
			array(
				'rules' => array(
					'schedule' => array(
						'start' => gmdate( 'Y-m-d\TH:i:s\Z', time() + 5 * DAY_IN_SECONDS ),
						'end'   => '',
					),
				),
			)
		);
		$this->modal(
			'Next year',
			array(),
			array(
				'rules' => array(
					'schedule' => array(
						'start' => gmdate( 'Y-m-d\TH:i:s\Z', time() + 60 * DAY_IN_SECONDS ),
						'end'   => '',
					),
				),
			)
		);
		wp_set_current_user( self::$admin );

		$upcoming = Runner::for_dashboard()['upcoming'];

		$this->assertSame( array( $soon ), wp_list_pluck( $upcoming, 'id' ) );
		$this->assertMatchesRegularExpression( '/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/', $upcoming[0]['starts'] );
	}

	public function test_the_schedule_and_its_overlaps() {
		$day      = static function ( $days ) {
			return gmdate( 'Y-m-d\TH:i:s\Z', ( new DateTimeImmutable( 'today', wp_timezone() ) )->modify( '+' . $days . ' days' )->getTimestamp() + HOUR_IN_SECONDS );
		};
		$schedule = static function ( $from, $to ) use ( $day ) {
			return array(
				'schedule' => array(
					'start' => null === $from ? '' : $day( $from ),
					'end'   => null === $to ? '' : $day( $to ),
				),
			);
		};

		$guide = $this->modal(
			'Christmas gift guide',
			array(),
			array(
				'triggers' => array( array( 'type' => 'load' ) ),
				'rules'    => $schedule( 7, 21 ),
			)
		);
		$hours = $this->modal(
			'Holiday hours',
			array( 'modalLayout' => 'bar' ),
			array(
				'triggers' => array( array( 'type' => 'load' ) ),
				'rules'    => $schedule( 17, 40 ),
			)
		);
		$this->modal( 'Black Friday', array(), array(), 'draft' );
		$this->modal( 'Ended', array(), array( 'rules' => $schedule( -10, -2 ) ) );
		wp_set_current_user( self::$admin );

		$result = Overlaps::schedule( 30 );
		$rows   = array_column( $result['modals'], null, 'title' );

		$this->assertSame( array( 'Black Friday', 'Christmas gift guide', 'Holiday hours' ), array_keys( $rows ) );
		$this->assertSame( 'draft', $rows['Black Friday']['status'] );
		$this->assertSame( '', $rows['Black Friday']['from'] );
		$this->assertSame( 'scheduled', $rows['Holiday hours']['status'] );
		// Past the window: open-ended on the timeline.
		$this->assertSame( '', $rows['Holiday hours']['to'] );
		$this->assertFalse( $rows['Holiday hours']['covers'] );
		$this->assertSame( 'Bar', $rows['Holiday hours']['label'] );

		$this->assertCount( 1, $result['conflicts'] );
		$conflict = $result['conflicts'][0];
		$this->assertSame( array( min( $guide, $hours ), max( $guide, $hours ) ), $conflict['modals'] );
		$this->assertSame( $hours, $conflict['allow'] );
		$this->assertSame( ( new DateTimeImmutable( 'today', wp_timezone() ) )->modify( '+17 days' )->format( 'Y-m-d' ), $conflict['from'] );
		$this->assertSame( ( new DateTimeImmutable( 'today', wp_timezone() ) )->modify( '+21 days' )->format( 'Y-m-d' ), $conflict['to'] );
	}

	public function test_where_they_are_seen_and_the_bottom_sheet_hint() {
		$sale    = $this->modal( 'Autumn sale' );
		$welcome = $this->modal( 'Welcome offer', array( 'mobileLayout' => 'sheet' ) );

		foreach ( array( $sale, $welcome ) as $id ) {
			Usage::record(
				array(
					$id . ':mobile'  => array(
						'shown'  => 400,
						'clicks' => 8,
					),
					$id . ':desktop' => array(
						'shown'  => 300,
						'clicks' => 30,
					),
					$id . ':tablet'  => array( 'shown' => 10 ),
				),
				$this->day( 1 )
			);
		}
		wp_set_current_user( self::$admin );

		$seen = Data::devices( '30d' );

		$this->assertSame(
			array(
				'mobile'  => 800,
				'tablet'  => 20,
				'desktop' => 600,
			),
			array_intersect_key( $seen['totals'], array_flip( array( 'mobile', 'tablet', 'desktop' ) ) )
		);
		$this->assertCount( 2, $seen['modals'] );

		// A deleted modal's views aren't in the totals.
		Usage::record( array( '999999:desktop' => array( 'shown' => 5000 ) ), $this->day( 1 ) );
		$this->assertSame( 600, Data::devices( '30d' )['totals']['desktop'] );
		// Already a sheet on phones: only the other is suggested.
		$this->assertSame( $sale, $seen['hint']['id'] );

		// Fewer than 200 views on a device: too few to tell.
		$few = $this->modal( 'Few' );
		Usage::record(
			array(
				$few . ':mobile'  => array( 'shown' => 150 ),
				$few . ':desktop' => array(
					'shown'  => 900,
					'clicks' => 90,
				),
			),
			$this->day( 1 )
		);
		$this->assertSame( $sale, Data::devices( '30d' )['hint']['id'] );
	}

	public function test_health_routes() {
		$this->only( array( TriggerNeverFires::ID ) );
		$id = $this->silent_modal();
		Runner::run( true );

		$this->assertSame( 401, $this->call( 'GET', '/modal-kit/v1/health' )->get_status() );

		wp_set_current_user( self::$subscriber );
		$this->assertSame( 403, $this->call( 'GET', '/modal-kit/v1/health' )->get_status() );
		$this->assertSame( 403, $this->call( 'POST', '/modal-kit/v1/health/trigger-never-fires:' . $id . '/fix' )->get_status() );

		wp_set_current_user( self::$admin );
		$response = $this->call( 'GET', '/modal-kit/v1/health' );
		$this->assertSame( 200, $response->get_status() );
		$this->assertCount( 1, $response->get_data()['problems'] );

		$response = $this->call( 'POST', '/modal-kit/v1/health/trigger-never-fires:' . $id . '/fix' );
		$this->assertSame( 200, $response->get_status() );
		$this->assertCount( 1, $response->get_data()['fixed'] );

		$response = $this->call( 'POST', '/modal-kit/v1/health/trigger-never-fires:' . $id . '/undo' );
		$this->assertSame( 200, $response->get_status() );

		$this->assertSame( 404, $this->call( 'POST', '/modal-kit/v1/health/trigger-never-fires:999999/ignore' )->get_status() );
		$this->assertSame( 404, $this->call( 'POST', '/modal-kit/v1/health/Bad Id/fix' )->get_status() );

		$response = $this->call( 'POST', '/modal-kit/v1/health/check' );
		$this->assertSame( 200, $response->get_status() );
		$this->assertGreaterThan( 0, $response->get_data()['checked'] );
	}

	public function test_the_report_route() {
		$id = $this->modal( 'Autumn sale', array( 'className' => 'is-style-harbor' ) );

		wp_set_current_user( self::$subscriber );
		$this->assertSame(
			403,
			$this->call(
				'POST',
				'/modal-kit/v1/health/report',
				array(
					'modal' => $id,
					'clash' => true,
				)
			)->get_status()
		);

		wp_set_current_user( self::$admin );
		$response = $this->call(
			'POST',
			'/modal-kit/v1/health/report',
			array(
				'modal' => $id,
				'clash' => true,
			)
		);
		$this->assertSame( 200, $response->get_status() );
		$this->assertTrue( get_post_meta( $id, ThemeClash::REPORT_META, true )['found'] );

		$post = self::factory()->post->create();
		$this->assertSame(
			404,
			$this->call(
				'POST',
				'/modal-kit/v1/health/report',
				array(
					'modal' => $post,
					'clash' => true,
				)
			)->get_status()
		);
	}

	public function test_the_dashboard_changes_a_modal() {
		$id      = $this->modal( 'Autumn sale', array( 'modalLayout' => 'bar' ), array(), 'publish', '<!-- wp:paragraph --><p>Ünïcode &amp; "quotes"</p><!-- /wp:paragraph -->' );
		$content = get_post_field( 'post_content', $id );

		wp_set_current_user( self::$subscriber );
		$this->assertSame( 403, $this->call( 'POST', '/modal-kit/v1/dashboard/modals/' . $id, array( 'allowConcurrent' => true ) )->get_status() );

		wp_set_current_user( self::$admin );
		$response = $this->call(
			'POST',
			'/modal-kit/v1/dashboard/modals/' . $id,
			array(
				'allowConcurrent' => true,
				'mobileLayout'    => 'sheet',
			)
		);
		$data     = $response->get_data();

		$this->assertSame( 200, $response->get_status() );
		$this->assertTrue( $data['allowConcurrent'] );
		$this->assertSame( 'sheet', $data['mobileLayout'] );
		$this->assertSame(
			array(
				'allowConcurrent' => false,
				'mobileLayout'    => 'auto',
			),
			$data['previous']
		);
		$this->assertStringContainsString( '<p>Ünïcode &amp; "quotes"</p>', get_post_field( 'post_content', $id ) );
		$this->assertStringContainsString( '"mobileLayout":"sheet"', get_post_field( 'post_content', $id ) );

		// Undone by sending the old values.
		$this->call( 'POST', '/modal-kit/v1/dashboard/modals/' . $id, $data['previous'] );
		$this->assertSame( $content, get_post_field( 'post_content', $id ) );
		$this->assertFalse( (bool) Meta::get( $id, 'allow_concurrent' ) );

		$this->assertSame( 400, $this->call( 'POST', '/modal-kit/v1/dashboard/modals/' . $id, array( 'mobileLayout' => 'sideways' ) )->get_status() );
		$this->assertSame( 404, $this->call( 'POST', '/modal-kit/v1/dashboard/modals/' . self::factory()->post->create(), array( 'allowConcurrent' => true ) )->get_status() );
	}

	public function test_schedule_and_devices_routes() {
		$this->assertSame( 401, $this->call( 'GET', '/modal-kit/v1/dashboard/schedule' )->get_status() );
		$this->assertSame( 401, $this->call( 'GET', '/modal-kit/v1/dashboard/devices' )->get_status() );

		wp_set_current_user( self::$admin );
		$schedule = $this->call( 'GET', '/modal-kit/v1/dashboard/schedule' );
		$this->assertSame( 200, $schedule->get_status() );
		$this->assertSame( 30, $schedule->get_data()['days'] );
		$this->assertSame( 400, $this->call( 'GET', '/modal-kit/v1/dashboard/schedule?days=400' )->get_status() );
		$this->assertSame( 200, $this->call( 'GET', '/modal-kit/v1/dashboard/devices?range=7d' )->get_status() );
	}

	public function test_the_settings_page_lists_the_checks() {
		$this->assertSame(
			array( 'trigger-never-fires', 'overlap', 'broken-link', 'theme-clash' ),
			wp_list_pluck( Runner::labels(), 'id' )
		);
	}
}
