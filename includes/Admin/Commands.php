<?php
/**
 * Modal Kit's commands in WordPress's command palette (Ctrl/⌘+K).
 *
 * @package ModalKit
 */

namespace ModalKit\Admin;

use ModalKit\Dashboard\Page;
use ModalKit\Pause;
use ModalKit\Plugin;
use ModalKit\PostType;

defined( 'ABSPATH' ) || exit;

/**
 * Loads a small script wherever WordPress loads the palette: every admin
 * screen from WordPress 6.9, the editors before then. Each command is there
 * only for people allowed to do what it does.
 */
final class Commands {

	/**
	 * Script handle.
	 */
	const HANDLE = 'modal-kit-commands';

	/**
	 * Registers hooks.
	 *
	 * @return void
	 */
	public function register_hooks() {
		// After WordPress has enqueued the palette (10).
		add_action( 'admin_enqueue_scripts', array( __CLASS__, 'enqueue' ), 20 );
	}

	/**
	 * What the current user may do from the palette.
	 *
	 * @return array<string, bool>
	 */
	public static function can() {
		$type = get_post_type_object( PostType::NAME );

		return array(
			'create'   => $type && current_user_can( $type->cap->create_posts ),
			'edit'     => $type && current_user_can( $type->cap->edit_posts ),
			'view'     => Page::can_view(),
			'pause'    => Pause::can_pause(),
			'settings' => SettingsPage::can_manage(),
		);
	}

	/**
	 * Enqueues the commands when the palette is on the page.
	 *
	 * @return void
	 */
	public static function enqueue() {
		if ( ! wp_script_is( 'wp-commands', 'enqueued' ) ) {
			return;
		}

		$can = self::can();

		if ( ! array_filter( $can ) ) {
			return;
		}

		$asset_file = Plugin::path( 'build/commands/index.asset.php' );

		if ( ! file_exists( $asset_file ) ) {
			return;
		}

		$asset  = require $asset_file;
		$screen = function_exists( 'get_current_screen' ) ? get_current_screen() : null;

		wp_enqueue_script( self::HANDLE, Plugin::url( 'build/commands/index.js' ), $asset['dependencies'], $asset['version'], true );
		wp_enqueue_style( self::HANDLE, Plugin::url( 'build/commands/style-index.css' ), array( 'wp-components' ), $asset['version'] );
		wp_set_script_translations( self::HANDLE, 'modal-kit', Plugin::path( 'languages' ) );

		$new = admin_url( 'post-new.php?post_type=' . PostType::NAME );

		wp_add_inline_script(
			self::HANDLE,
			'window.modalKitCommands = ' . wp_json_encode(
				array(
					'can'         => $can,
					'paused'      => Pause::is_paused(),
					'modalEditor' => $screen && $screen->is_block_editor() && PostType::NAME === $screen->post_type,
					'modalScreen' => $screen && PostType::NAME === $screen->post_type,
					'urls'        => array(
						'add'       => $new,
						'dashboard' => Page::url(),
						'guide'     => add_query_arg( 'guide', '1', Page::url() ),
						'settings'  => SettingsPage::url(),
						'edit'      => admin_url( 'post.php?action=edit&post=' ),
					),
				)
			) . ';',
			'before'
		);
	}
}
