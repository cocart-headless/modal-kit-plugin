<?php
/**
 * The Settings page shell and its classic fallback.
 *
 * @package ModalKit
 */

use ModalKit\Admin\SettingsPage;
use ModalKit\PostType;

/**
 * @covers \ModalKit\Admin\SettingsPage
 */
class SettingsPageTest extends WP_UnitTestCase {

	public function tear_down() {
		unset( $_GET['classic'] );
		wp_dequeue_script( SettingsPage::HANDLE );
		wp_deregister_script( SettingsPage::HANDLE );
		wp_dequeue_style( SettingsPage::HANDLE );
		wp_deregister_style( SettingsPage::HANDLE );

		parent::tear_down();
	}

	private function render() {
		ob_start();
		( new SettingsPage() )->render();
		return (string) ob_get_clean();
	}

	public function test_the_classic_screen_has_its_own_address() {
		$this->assertSame(
			admin_url( 'edit.php?post_type=' . PostType::NAME . '&page=' . SettingsPage::SLUG . '&classic=1' ),
			SettingsPage::classic_url()
		);

		$this->assertFalse( SettingsPage::is_classic() );
		$_GET['classic'] = '1';
		$this->assertTrue( SettingsPage::is_classic() );
		$_GET['classic'] = 'yes';
		$this->assertFalse( SettingsPage::is_classic() );
	}

	public function test_the_page_links_to_the_classic_screen_if_the_app_does_not_start() {
		$html = $this->render();

		$this->assertStringContainsString( 'id="modal-kit-settings"', $html );
		$this->assertStringContainsString( 'class="wp-header-end"', $html );
		$this->assertStringContainsString( 'id="modal-kit-settings-fallback"', $html );
		$this->assertStringContainsString( 'style="display:none"', $html );
		$this->assertStringContainsString( esc_url( SettingsPage::classic_url() ), $html );
		$this->assertStringContainsString( '<script', $html );
	}

	public function test_the_classic_screen_is_the_earlier_shell() {
		$_GET['classic'] = '1';
		$html            = $this->render();

		$this->assertStringContainsString( '<h1>Settings</h1><div id="modal-kit-settings">', $html );
		$this->assertStringNotContainsString( 'modal-kit-settings-fallback', $html );
	}

	public function test_each_screen_loads_its_own_app() {
		if ( ! file_exists( MODAL_KIT_PATH . 'build/admin/settings-classic.js' ) ) {
			$this->markTestSkipped( 'Needs a build.' );
		}

		$hook = PostType::NAME . '_page_' . SettingsPage::SLUG;

		( new SettingsPage() )->enqueue( $hook );
		$this->assertStringEndsWith( 'build/admin/settings.js', wp_scripts()->registered[ SettingsPage::HANDLE ]->src );
		$this->assertStringContainsString( '"classicUrl"', wp_scripts()->get_data( SettingsPage::HANDLE, 'before' )[1] );

		wp_dequeue_script( SettingsPage::HANDLE );
		wp_deregister_script( SettingsPage::HANDLE );
		wp_dequeue_style( SettingsPage::HANDLE );
		wp_deregister_style( SettingsPage::HANDLE );

		$_GET['classic'] = '1';
		( new SettingsPage() )->enqueue( $hook );
		$this->assertStringEndsWith( 'build/admin/settings-classic.js', wp_scripts()->registered[ SettingsPage::HANDLE ]->src );
		$this->assertStringEndsWith( 'build/admin/style-settings-classic.css', wp_styles()->registered[ SettingsPage::HANDLE ]->src );
	}

	public function test_the_app_knows_the_version() {
		$this->assertSame( MODAL_KIT_VERSION, SettingsPage::data()['version'] );
	}
}
