<?php
/**
 * The Settings screen.
 *
 * @package ModalKit
 */

namespace ModalKit\Admin;

use ModalKit\Access;
use ModalKit\Accessibility;
use ModalKit\Editor;
use ModalKit\Dashboard\Page;
use ModalKit\Health\Runner;
use ModalKit\Pause;
use ModalKit\Admin\ModalList;
use ModalKit\Plugin;
use ModalKit\PostType;
use ModalKit\Preview;
use ModalKit\Settings;
use ModalKit\Styles;
use ModalKit\ThemeTokens;
use ModalKit\Upsell;
use ModalKit\Usage;
use ModalKit\Wizard;

defined( 'ABSPATH' ) || exit;

/**
 * A single admin page under the Modal Kit menu. The React app reads and
 * writes the settings through core-data (/wp/v2/settings). The classic
 * screen (&classic=1) is the same settings in the earlier layout, kept as a
 * fallback.
 *
 * People given "Change settings" in Settings → Access who can't manage the
 * whole site use it too. WordPress's settings route is only for site
 * managers, so on this page their settings requests go to Modal Kit's own
 * route, which has only Modal Kit's settings.
 */
final class SettingsPage {

	/**
	 * Page slug.
	 */
	const SLUG = 'modal-kit-settings';

	/**
	 * Script handle.
	 */
	const HANDLE = 'modal-kit-settings';

	/**
	 * Registers hooks.
	 *
	 * @return void
	 */
	public function register_hooks() {
		add_action( 'admin_menu', array( $this, 'menu' ) );
		add_action( 'admin_enqueue_scripts', array( $this, 'enqueue' ) );
		add_filter( 'plugin_action_links_' . plugin_basename( MODAL_KIT_FILE ), array( $this, 'plugin_links' ) );
		// The classic screen saves through options.php.
		add_filter( 'option_page_capability_' . Settings::GROUP, array( __CLASS__, 'capability' ) );
	}

	/**
	 * The capability Settings needs: "Change settings" from Settings →
	 * Access once the site's roles have it, else managing the site.
	 *
	 * @return string
	 */
	public static function capability() {
		return Access::enforced() ? Access::SETTINGS : 'manage_options';
	}

	/**
	 * Whether the current user can change Modal Kit's settings.
	 *
	 * @return bool
	 */
	public static function can_manage() {
		return current_user_can( self::capability() );
	}

	/**
	 * URL of the settings page, optionally on a tab.
	 *
	 * @param string $tab Tab (general, display, accessibility, tools, pro).
	 * @return string
	 */
	public static function url( $tab = '' ) {
		$url = admin_url( 'edit.php?post_type=' . PostType::NAME . '&page=' . self::SLUG );

		return $tab ? $url . '#' . $tab : $url;
	}

	/**
	 * URL of the classic settings screen.
	 *
	 * @return string
	 */
	public static function classic_url() {
		return add_query_arg( 'classic', '1', self::url() );
	}

	/**
	 * Whether this request is for the classic screen.
	 *
	 * @return bool
	 */
	public static function is_classic() {
		// A display choice in the URL, not a form submission.
		// phpcs:ignore WordPress.Security.NonceVerification.Recommended
		return isset( $_GET['classic'] ) && '1' === sanitize_key( wp_unslash( $_GET['classic'] ) );
	}

	/**
	 * Adds Settings under the Modal Kit menu.
	 *
	 * @return void
	 */
	public function menu() {
		add_submenu_page(
			'edit.php?post_type=' . PostType::NAME,
			__( 'Modal Kit Settings', 'modal-kit' ),
			__( 'Settings', 'modal-kit' ),
			self::capability(),
			self::SLUG,
			array( $this, 'render' )
		);
	}

	/**
	 * The page shell; the app renders into it. If the app hasn't started
	 * after a few seconds, a notice links to the classic screen.
	 *
	 * @return void
	 */
	public function render() {
		if ( self::is_classic() ) {
			printf(
				'<div class="wrap modal-kit-settings"><h1>%1$s</h1><div id="modal-kit-settings"><p>%2$s</p></div></div>',
				esc_html__( 'Settings', 'modal-kit' ),
				esc_html__( 'Loading…', 'modal-kit' )
			);

			return;
		}

		printf(
			'<div class="wrap modal-kit-settings"><hr class="wp-header-end"><div id="modal-kit-settings"><h1>%1$s</h1><p>%2$s</p><div id="modal-kit-settings-fallback" class="notice notice-warning inline modal-kit-settings__fallback" style="display:none"><p>%3$s <a href="%4$s">%5$s</a></p></div></div></div>',
			esc_html__( 'Settings', 'modal-kit' ),
			esc_html__( 'Loading…', 'modal-kit' ),
			esc_html__( 'The Settings page didn’t load.', 'modal-kit' ),
			esc_url( self::classic_url() ),
			esc_html__( 'Open the classic Settings page', 'modal-kit' )
		);

		// The app replaces the notice when it starts; if it hasn't, show it.
		wp_print_inline_script_tag( 'setTimeout(function(){var n=document.getElementById("modal-kit-settings-fallback");if(n){n.style.display="";}},8000);' );
	}

	/**
	 * Settings row link on the Plugins screen ("Go Pro" is added in Upsell).
	 *
	 * @param array<string, string> $links Links.
	 * @return array<string, string>
	 */
	public function plugin_links( $links ) {
		return array_merge(
			array( 'settings' => '<a href="' . esc_url( self::url() ) . '">' . esc_html__( 'Settings', 'modal-kit' ) . '</a>' ),
			$links
		);
	}

	/**
	 * Enqueues the app on its page.
	 *
	 * @param string $hook Admin page hook.
	 * @return void
	 */
	public function enqueue( $hook ) {
		if ( PostType::NAME . '_page_' . self::SLUG !== $hook ) {
			return;
		}

		$entry      = self::is_classic() ? 'settings-classic' : 'settings';
		$asset_file = Plugin::path( 'build/admin/' . $entry . '.asset.php' );

		if ( ! file_exists( $asset_file ) ) {
			return;
		}

		$asset = require $asset_file;

		wp_enqueue_script( self::HANDLE, Plugin::url( 'build/admin/' . $entry . '.js' ), $asset['dependencies'], $asset['version'], true );
		wp_enqueue_style( self::HANDLE, Plugin::url( 'build/admin/style-' . $entry . '.css' ), array( 'wp-components' ), $asset['version'] );
		wp_set_script_translations( self::HANDLE, 'modal-kit', Plugin::path( 'languages' ) );
		wp_add_inline_script( self::HANDLE, 'window.modalKitSettings = ' . wp_json_encode( self::data() ) . ';', 'before' );

		if ( ! current_user_can( 'manage_options' ) ) {
			wp_add_inline_script(
				'wp-api-fetch',
				'wp.apiFetch.use(function(o,n){var p=o.path||"";if(/^\/?wp\/v2\/settings(?=[?\/]|$)/.test(p)){o=Object.assign({},o,{path:p.replace(/^\/?wp\/v2\/settings/,"/modal-kit/v1/settings")});}return n(o);});',
				'after'
			);
		}
	}

	/**
	 * What the app needs besides the settings themselves.
	 *
	 * @return array<string, mixed>
	 */
	public static function data() {
		$counts = wp_count_posts( PostType::NAME );
		$theme  = wp_get_theme();
		$roles  = array();

		foreach ( wp_roles()->get_names() as $slug => $name ) {
			$roles[] = array(
				'slug' => $slug,
				'name' => translate_user_role( $name ),
			);
		}

		$palette = wp_get_global_settings( array( 'color', 'palette' ) );
		$colors  = array();

		foreach ( array( 'theme', 'default' ) as $origin ) {
			if ( ! empty( $palette[ $origin ] ) ) {
				$colors = array_values( $palette[ $origin ] );
				break;
			}
		}

		return array(
			'version'      => MODAL_KIT_VERSION,
			'classicUrl'   => self::classic_url(),
			'site'         => array(
				'modals'     => (int) $counts->publish + (int) $counts->draft + (int) $counts->future + (int) $counts->private,
				'active'     => count( ModalList::ids_for_view( 'active' ) ),
				'theme'      => $theme->get( 'Name' ),
				'blockTheme' => wp_is_block_theme(),
				'home'       => home_url( '/' ),
			),
			'roles'        => $roles,
			'palette'      => $colors,
			'overriding'   => Accessibility::overriding_count(),
			'previewUrl'   => Preview::url(),
			'proUrl'       => Upsell::PRO_URL,
			// Settings → Styles: the Style editor note (Pro removes it).
			'proListings'  => Upsell::listings( 'styles' ),
			'dismissed'    => Upsell::dismissed(),
			// What a style preview loads (the Pro Style editor).
			'previewCss'   => array(
				Plugin::url( 'build/blocks/modal/style-index.css' ),
				Plugin::url( 'assets/fonts/fonts.css' ),
			),
			'accountUrl'   => Upsell::ACCOUNT_URL,
			'isProActive'  => defined( 'MODAL_KIT_PRO_VERSION' ),
			'wizardUrl'    => Wizard::url(),
			'styles'       => Styles::for_js(),
			'themeTile'    => ThemeTokens::preview(),
			'themeName'    => wp_get_theme()->get( 'Name' ),
			'fonts'        => Styles::available_fonts(),
			'exportUrl'    => wp_nonce_url( admin_url( 'admin-post.php?action=' . \ModalKit\Rest\StyleLibrary::EXPORT_ACTION ), \ModalKit\Rest\StyleLibrary::EXPORT_ACTION ),
			'themePrimary' => Editor::theme_primary(),
			// Settings → Dashboard → Usage counts.
			'usage'        => array(
				'policy'     => Usage::policy_text(),
				'ownCounter' => Usage::own_counter(),
			),
			// Settings → Dashboard → Problem checks.
			'health'       => array(
				'checks' => Runner::labels(),
			),
			// Settings → Tools → Pause all modals.
			'pause'        => Pause::data(),
			'dashboardUrl' => Page::url(),
			// Settings → Access.
			'access'       => array(
				'roles'    => Access::screen(),
				'enforced' => Access::enforced(),
			),
			// Updates, import, export, the setup wizard and the uninstall
			// switch stay with people who can manage the whole site.
			'canAdmin'     => current_user_can( 'manage_options' ),
		);
	}
}
