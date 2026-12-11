<?php
/**
 * All Modals before the first modal.
 *
 * @package ModalKit
 */

use ModalKit\Admin\FirstModal;
use ModalKit\PostType;

/**
 * @covers \ModalKit\Admin\FirstModal
 */
class FirstModalTest extends WP_UnitTestCase {

	public function set_up() {
		parent::set_up();

		wp_set_current_user( self::factory()->user->create( array( 'role' => 'administrator' ) ) );
		update_option( 'active_plugins', array() );
	}

	public function tear_down() {
		unset( $_GET['post_status'], $_GET['s'] );
		remove_all_filters( 'modal_kit_newsletter_plugins' );
		remove_all_filters( 'modal_kit_first_modal' );
		update_option( 'active_plugins', array() );

		parent::tear_down();
	}

	/**
	 * Marks plugins active (the files needn't exist).
	 *
	 * @param string[] $files Plugin files.
	 * @return void
	 */
	private function activate( array $files ) {
		update_option( 'active_plugins', $files );
	}

	public function test_it_shows_only_while_the_site_has_no_modals() {
		$this->assertTrue( FirstModal::applies() );

		$id = self::factory()->post->create(
			array(
				'post_type'   => PostType::NAME,
				'post_status' => 'draft',
			)
		);
		$this->assertFalse( FirstModal::applies() );

		// Modals in the bin don't count.
		wp_trash_post( $id );
		$this->assertSame( 0, FirstModal::count() );
		$this->assertTrue( FirstModal::applies() );
	}

	public function test_not_in_the_bin_or_a_search_or_for_people_who_cannot_add_modals() {
		$_GET['post_status'] = 'trash';
		$this->assertFalse( FirstModal::applies() );
		unset( $_GET['post_status'] );

		$_GET['s'] = 'sale';
		$this->assertFalse( FirstModal::applies() );
		unset( $_GET['s'] );

		wp_set_current_user( self::factory()->user->create( array( 'role' => 'subscriber' ) ) );
		$this->assertFalse( FirstModal::applies() );
	}

	public function test_an_announcement_when_nothing_is_found() {
		$suggestion = FirstModal::suggestion();

		$this->assertSame( 'announcement', $suggestion['kind'] );
		$this->assertSame( '', $suggestion['plugin'] );
		$this->assertSame( 'modal-kit/event-announcement', $suggestion['pattern'] );
		$this->assertSame( 'Event announcement', $suggestion['title'] );
		$this->assertStringContainsString( 'mk_pattern=modal-kit%2Fevent-announcement', $suggestion['url'] );
		$this->assertSame( 'We’d start with an announcement. It uses your theme’s colors and fonts.', FirstModal::sentence( $suggestion ) );
	}

	public function test_a_promotion_with_woocommerce() {
		$this->activate( array( 'woocommerce/woocommerce.php' ) );
		$suggestion = FirstModal::suggestion();

		$this->assertSame( 'promo', $suggestion['kind'] );
		$this->assertSame( 'modal-kit/discount-code', $suggestion['pattern'] );
		$this->assertSame( 'We found WooCommerce, so we’d start with a promotion. It uses your theme’s colors and fonts.', FirstModal::sentence( $suggestion ) );
	}

	public function test_a_newsletter_plugin_comes_first() {
		$this->activate( array( 'woocommerce/woocommerce.php', 'mailpoet/mailpoet.php' ) );
		$suggestion = FirstModal::suggestion();

		$this->assertSame( 'newsletter', $suggestion['kind'] );
		$this->assertSame( 'MailPoet', $suggestion['plugin'] );
		$this->assertSame( 'modal-kit/monthly-letter', $suggestion['pattern'] );
		$this->assertSame( 'We found MailPoet, so we’d start with a newsletter sign-up. It uses your theme’s colors and fonts.', FirstModal::sentence( $suggestion ) );

		add_filter(
			'modal_kit_newsletter_plugins',
			static function () {
				return array( 'my-letters/my-letters.php' => 'My Letters' );
			}
		);
		$this->assertSame( 'promo', FirstModal::suggestion()['kind'] );

		$this->activate( array( 'my-letters/my-letters.php' ) );
		$this->assertSame( 'My Letters', FirstModal::suggestion()['plugin'] );
	}

	public function test_the_filter_and_a_missing_template() {
		add_filter(
			'modal_kit_first_modal',
			static function ( $suggestion ) {
				$suggestion['pattern'] = 'modal-kit/video-tour';
				return $suggestion;
			}
		);
		$this->assertSame( 'Video tour', FirstModal::suggestion()['title'] );

		remove_all_filters( 'modal_kit_first_modal' );
		add_filter(
			'modal_kit_first_modal',
			static function ( $suggestion ) {
				$suggestion['pattern'] = 'nope/missing';
				$suggestion['kind']    = 'odd';
				return $suggestion;
			}
		);
		$suggestion = FirstModal::suggestion();
		$this->assertSame( '', $suggestion['pattern'] );
		$this->assertSame( '', $suggestion['url'] );
		$this->assertSame( 'announcement', $suggestion['kind'] );
	}

	public function test_it_draws_the_suggestion_once_above_the_table() {
		set_current_screen( 'edit-' . PostType::NAME );
		$this->activate( array( 'mailpoet/mailpoet.php' ) );

		$first = new FirstModal();
		$first->load();

		$this->assertStringContainsString( 'modal-kit-list-empty', apply_filters( 'admin_body_class', '' ) );

		ob_start();
		do_action( 'manage_posts_extra_tablenav', 'top' );
		do_action( 'manage_posts_extra_tablenav', 'bottom' );
		do_action( 'manage_posts_extra_tablenav', 'top' );
		$html = (string) ob_get_clean();

		$this->assertSame( 1, substr_count( $html, 'modal-kit-first"' ) );
		$this->assertStringContainsString( 'Your first modal, picked for your site', $html );
		$this->assertStringContainsString( 'Monthly letter', $html );
		$this->assertStringContainsString( 'Use this template', $html );
		$this->assertStringContainsString( 'mk_pattern=modal-kit%2Fmonthly-letter', $html );
		$this->assertStringContainsString( 'mk_pattern=blank', $html );
		$this->assertStringContainsString( 'Browse all templates', $html );

		remove_all_filters( 'admin_body_class' );
		remove_all_actions( 'manage_posts_extra_tablenav' );
		set_current_screen( 'front' );
	}

	public function test_nothing_is_added_on_other_screens_or_with_modals() {
		set_current_screen( 'edit-post' );
		( new FirstModal() )->load();
		$this->assertFalse( has_action( 'manage_posts_extra_tablenav' ) );

		set_current_screen( 'edit-' . PostType::NAME );
		self::factory()->post->create( array( 'post_type' => PostType::NAME ) );
		( new FirstModal() )->load();
		$this->assertFalse( has_action( 'manage_posts_extra_tablenav' ) );

		set_current_screen( 'front' );
	}
}
