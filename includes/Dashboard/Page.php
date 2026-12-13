<?php
/**
 * The Dashboard page, the Modal Kit menu's order and the Pro preview pages.
 *
 * @package ModalKit
 */

namespace ModalKit\Dashboard;

use ModalKit\Access;
use ModalKit\Admin\SettingsPage;
use ModalKit\Meta;
use ModalKit\Milestones;
use ModalKit\Pause;
use ModalKit\Patterns;
use ModalKit\Plugin;
use ModalKit\PostType;
use ModalKit\Settings;
use ModalKit\Styles;
use ModalKit\Upsell;
use ModalKit\Usage;
use ModalKit\Wizard;

defined( 'ABSPATH' ) || exit;

/**
 * The first item under Modal Kit, so the menu opens on it. The page frame
 * (title, buttons, panel headings) is printed here and the app fills in
 * the numbers. Without Pro, Results, A/B Tests and Submissions open pages
 * drawn from sample data; Pro registers the same slugs first, so its own
 * pages win.
 */
final class Page {

	/**
	 * Page slug.
	 */
	const SLUG = 'modal-kit-dashboard';

	/**
	 * Script handle.
	 */
	const HANDLE = 'modal-kit-dashboard';

	/**
	 * Script handle of the Pro preview pages.
	 */
	const PREVIEW_HANDLE = 'modal-kit-pro-preview';

	/**
	 * Pro's pages: slug => which preview.
	 */
	const PRO_PAGES = array(
		'modal-kit-results'     => 'results',
		'modal-kit-tests'       => 'tests',
		'modal-kit-submissions' => 'submissions',
	);

	/**
	 * Page hooks, by slug.
	 *
	 * @var array<string, string>
	 */
	private $hooks = array();

	/**
	 * Registers hooks.
	 *
	 * @return void
	 */
	public function register_hooks() {
		add_action( 'admin_menu', array( $this, 'menu' ) );
		// After Pro (9) and every other plugin has added its pages.
		add_action( 'admin_menu', array( $this, 'pro_pages' ), 20 );
		add_action( 'admin_menu', array( __CLASS__, 'order' ), 1000 );
		add_action( 'admin_enqueue_scripts', array( $this, 'enqueue' ) );
		add_action( 'admin_enqueue_scripts', array( __CLASS__, 'menu_style' ) );
		add_filter( 'screen_settings', array( $this, 'screen_settings' ), 10, 2 );
		add_filter( 'submenu_file', array( __CLASS__, 'submenu_file' ), 10, 2 );
	}

	/**
	 * Marks the open page in the menu when it's reached through admin.php
	 * (admin.php?page=modal-kit-dashboard) rather than its own address under
	 * the modal list: WordPress opens the page either way, but only marks
	 * it current in the menu for its own address.
	 *
	 * @param string|null $submenu_file The menu item WordPress marks current.
	 * @param string      $parent_file  The open top-level menu.
	 * @return string|null
	 */
	public static function submenu_file( $submenu_file, $parent_file ) {
		global $plugin_page, $submenu, $pagenow;

		if ( $submenu_file || 'admin.php' !== $pagenow || self::parent() !== $parent_file || ! is_string( $plugin_page ) || '' === $plugin_page ) {
			return $submenu_file;
		}

		foreach ( (array) ( $submenu[ $parent_file ] ?? array() ) as $item ) {
			if ( ( $item[2] ?? '' ) === $plugin_page ) {
				return $plugin_page;
			}
		}

		return $submenu_file;
	}

	/**
	 * Whether the current user can open the Dashboard. Before the site's
	 * data is upgraded, roles don't have the capability yet, so anyone who
	 * could see the modal list can.
	 *
	 * @return bool
	 */
	public static function can_view() {
		return current_user_can( self::capability() );
	}

	/**
	 * The capability the Dashboard and the Pro preview pages need.
	 *
	 * @return string
	 */
	public static function capability() {
		return Access::enforced() ? Access::VIEW : 'edit_posts';
	}

	/**
	 * The parent menu's slug.
	 *
	 * @return string
	 */
	private static function parent() {
		return 'edit.php?post_type=' . PostType::NAME;
	}

	/**
	 * URL of the Dashboard.
	 *
	 * @return string
	 */
	public static function url() {
		return admin_url( self::parent() . '&page=' . self::SLUG );
	}

	/**
	 * URL of one of Pro's pages (the preview without Pro).
	 *
	 * @param string $slug Page slug.
	 * @return string
	 */
	public static function pro_url( $slug ) {
		return admin_url( self::parent() . '&page=' . $slug );
	}

	/**
	 * Adds the Dashboard as the first item.
	 *
	 * @return void
	 */
	public function menu() {
		$hook = add_submenu_page(
			self::parent(),
			__( 'Modal Kit Dashboard', 'modal-kit' ),
			__( 'Dashboard', 'modal-kit' ),
			self::capability(),
			self::SLUG,
			array( $this, 'render' ),
			0
		);

		if ( $hook ) {
			$this->hooks[ self::SLUG ] = $hook;
		}
	}

	/**
	 * Adds Results, A/B Tests and Submissions with a PRO badge, unless Pro
	 * has already added them.
	 *
	 * @return void
	 */
	public function pro_pages() {
		global $submenu;

		$taken = array();

		foreach ( (array) ( $submenu[ self::parent() ] ?? array() ) as $item ) {
			$taken[ (string) ( $item[2] ?? '' ) ] = true;
		}

		$titles = array(
			'modal-kit-results'     => __( 'Results', 'modal-kit' ),
			'modal-kit-tests'       => __( 'A/B Tests', 'modal-kit' ),
			'modal-kit-submissions' => __( 'Submissions', 'modal-kit' ),
		);

		foreach ( self::PRO_PAGES as $slug => $page ) {
			if ( isset( $taken[ $slug ] ) ) {
				continue;
			}

			$hook = add_submenu_page(
				self::parent(),
				$titles[ $slug ],
				esc_html( $titles[ $slug ] ) . ' <span class="modal-kit-menu-pro">' . esc_html__( 'Pro', 'modal-kit' ) . '</span>',
				self::capability(),
				$slug,
				array( $this, 'render_pro_page' )
			);

			if ( $hook ) {
				$this->hooks[ $slug ] = $hook;
			}
		}
	}

	/**
	 * Puts the menu in order: Dashboard, All Modals, Add New Modal, Results,
	 * A/B Tests, Submissions, then other plugins' items, then Settings.
	 *
	 * @return void
	 */
	public static function order() {
		global $submenu;

		$parent = self::parent();

		if ( empty( $submenu[ $parent ] ) || ! is_array( $submenu[ $parent ] ) ) {
			return;
		}

		$first = array( self::SLUG, $parent, 'post-new.php?post_type=' . PostType::NAME, 'modal-kit-results', 'modal-kit-tests', 'modal-kit-submissions' );
		$last  = array( SettingsPage::SLUG );
		$head  = array();
		$tail  = array();
		$rest  = array();

		foreach ( $submenu[ $parent ] as $item ) {
			$slug = (string) ( $item[2] ?? '' );
			$at   = array_search( $slug, $first, true );

			if ( false !== $at ) {
				$head[ $at ][] = $item;
			} elseif ( in_array( $slug, $last, true ) ) {
				$tail[] = $item;
			} else {
				$rest[] = $item;
			}
		}

		ksort( $head );

		$ordered = array();

		foreach ( $head as $items ) {
			foreach ( $items as $item ) {
				$ordered[] = $item;
			}
		}

		// phpcs:ignore WordPress.WP.GlobalVariablesOverride.Prohibited -- Reordering the plugin's own submenu.
		$submenu[ $parent ] = array_merge( $ordered, $rest, $tail );
	}

	/**
	 * The PRO badge in the menu, on every admin screen.
	 *
	 * @return void
	 */
	public static function menu_style() {
		wp_add_inline_style(
			'admin-menu',
			'#adminmenu .modal-kit-menu-pro{display:inline-block;margin-left:4px;padding:0 4px;border:1px solid currentColor;border-radius:2px;font-size:9px;line-height:14px;font-weight:600;text-transform:uppercase;vertical-align:1px;opacity:.85}'
		);
	}

	/**
	 * Whether a page hook is one of this class's pages.
	 *
	 * @param string $hook Page hook.
	 * @return string The page's slug, or ''.
	 */
	private function page_for( $hook ) {
		$slug = array_search( $hook, $this->hooks, true );

		return false === $slug ? '' : (string) $slug;
	}

	/**
	 * The container the app fills in the Screen Options panel.
	 *
	 * @param string     $settings Screen settings HTML.
	 * @param \WP_Screen $screen   Screen.
	 * @return string
	 */
	public function screen_settings( $settings, $screen ) {
		// Nothing to arrange before the first modal.
		if ( ! $screen instanceof \WP_Screen || self::SLUG !== $this->page_for( (string) $screen->id ) || ! self::has_modals() ) {
			return $settings;
		}

		return $settings . '<div id="modal-kit-screen-options" class="modal-kit-screen-options"><p>' . esc_html__( 'Loading…', 'modal-kit' ) . '</p></div>';
	}

	/**
	 * Whether this person sees the first-run state: no modals yet.
	 *
	 * @return bool
	 */
	private static function has_modals() {
		$counts = (array) wp_count_posts( PostType::NAME );
		unset( $counts['trash'], $counts['auto-draft'], $counts['inherit'] );

		return array_sum( array_map( 'intval', $counts ) ) > 0;
	}

	/**
	 * The page frame: title, Add New Modal, and every panel's heading over
	 * a skeleton. The app replaces the skeletons; if it hasn't started
	 * after a few seconds, a notice says so.
	 *
	 * @return void
	 */
	public function render() {
		$layout = Layout::get( get_current_user_id() );
		$data   = self::data();

		echo '<div class="wrap modal-kit-dashboard">';
		echo '<div class="modal-kit-dashboard__head">';
		echo '<h1 class="wp-heading-inline">' . esc_html__( 'Dashboard', 'modal-kit' ) . '</h1>';

		if ( $data['can']['create'] ) {
			echo ' <a href="' . esc_url( $data['urls']['add'] ) . '" class="page-title-action">' . esc_html__( 'Add New Modal', 'modal-kit' ) . '</a>';
		}

		echo '<div id="modal-kit-dashboard-tools" class="modal-kit-dashboard__tools"></div>';
		echo '</div>';
		echo '<hr class="wp-header-end">';
		echo '<div id="modal-kit-dashboard" class="modal-kit-dashboard__app">';

		if ( $data['hasModals'] ) {
			$columns = Panels::arrange( $layout );
			$hidden  = array();

			if ( ! $data['proListings'] ) {
				$hidden['pro-note'] = true;
			}

			foreach ( $columns['top'] as $panel ) {
				if ( 'summary' === $panel['id'] ) {
					echo '<div class="modal-kit-tiles is-loading" aria-hidden="true">';
					echo str_repeat( '<div class="modal-kit-tile"><span class="modal-kit-skeleton is-label"></span><span class="modal-kit-skeleton is-value"></span><span class="modal-kit-skeleton is-note"></span></div>', count( $layout['tiles'] ?? Panels::default_tiles() ) ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- Fixed markup.
					echo '</div>';
				}
			}

			echo '<div class="modal-kit-dashboard__columns">';

			foreach ( array( 'main', 'side' ) as $column ) {
				echo '<div class="modal-kit-dashboard__column is-' . esc_attr( $column ) . '">';

				foreach ( $columns[ $column ] as $panel ) {
					if ( isset( $hidden[ $panel['id'] ] ) ) {
						continue;
					}

					self::panel_frame( $panel['title'] );
				}

				echo '</div>';
			}

			echo '</div>';
		} else {
			echo '<div class="modal-kit-dashboard__columns"><div class="modal-kit-dashboard__column is-main">';
			/* translators: %s: plugin name. */
			self::panel_frame( sprintf( __( 'Welcome to %s', 'modal-kit' ), 'Modal Kit' ) );
			echo '</div><div class="modal-kit-dashboard__column is-side">';
			self::panel_frame( __( 'Results', 'modal-kit' ) );
			self::panel_frame( __( 'Your setup', 'modal-kit' ) );
			echo '</div></div>';
		}

		printf(
			'<div id="modal-kit-dashboard-fallback" class="notice notice-warning inline" style="display:none"><p>%1$s <a href="%2$s">%3$s</a></p></div>',
			esc_html__( 'The Dashboard didn’t load.', 'modal-kit' ),
			esc_url( admin_url( self::parent() ) ),
			esc_html__( 'Open All Modals', 'modal-kit' )
		);

		echo '</div></div>';

		// The app replaces the frame when it starts; if it hasn't, say so.
		wp_print_inline_script_tag( 'setTimeout(function(){var n=document.getElementById("modal-kit-dashboard-fallback");if(n){n.style.display="";}},8000);' );
	}

	/**
	 * One panel's frame: its heading over skeleton rows.
	 *
	 * @param string $title Heading.
	 * @return void
	 */
	private static function panel_frame( $title ) {
		echo '<section class="modal-kit-panel is-loading"><div class="modal-kit-panel__header"><h2 class="modal-kit-panel__title">' . esc_html( $title ) . '</h2></div><div class="modal-kit-panel__body" aria-hidden="true">';
		echo str_repeat( '<div class="modal-kit-skeleton-row"><span class="modal-kit-skeleton is-line"></span><span class="modal-kit-skeleton is-short"></span></div>', 3 ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- Fixed markup.
		echo '</div></section>';
	}

	/**
	 * A Pro preview page's frame; the app draws the sample page into it.
	 *
	 * @return void
	 */
	public function render_pro_page() {
		// phpcs:ignore WordPress.Security.NonceVerification.Recommended -- Which page, not a form submission.
		$slug  = isset( $_GET['page'] ) ? sanitize_key( wp_unslash( $_GET['page'] ) ) : '';
		$page  = self::PRO_PAGES[ $slug ] ?? 'results';
		$title = array(
			'results'     => __( 'Results', 'modal-kit' ),
			'tests'       => __( 'A/B Tests', 'modal-kit' ),
			'submissions' => __( 'Submissions', 'modal-kit' ),
		);

		printf(
			'<div class="wrap modal-kit-pro-preview"><div id="modal-kit-pro-preview" data-page="%1$s"><h1>%2$s</h1><p>%3$s</p></div></div>',
			esc_attr( $page ),
			esc_html( $title[ $page ] ),
			esc_html__( 'Loading…', 'modal-kit' )
		);
	}

	/**
	 * Enqueues the Dashboard app or the Pro preview on their pages.
	 *
	 * @param string $hook Admin page hook.
	 * @return void
	 */
	public function enqueue( $hook ) {
		$slug = $this->page_for( (string) $hook );

		if ( '' === $slug ) {
			return;
		}

		$is_dashboard = self::SLUG === $slug;
		$entry        = $is_dashboard ? 'dashboard' : 'pro-preview';
		$handle       = $is_dashboard ? self::HANDLE : self::PREVIEW_HANDLE;
		$asset_file   = Plugin::path( 'build/admin/' . $entry . '.asset.php' );

		if ( ! file_exists( $asset_file ) ) {
			return;
		}

		$asset = require $asset_file;

		wp_enqueue_script( $handle, Plugin::url( 'build/admin/' . $entry . '.js' ), $asset['dependencies'], $asset['version'], true );
		wp_enqueue_style( $handle, Plugin::url( 'build/admin/style-' . $entry . '.css' ), array( 'wp-components' ), $asset['version'] );
		wp_set_script_translations( $handle, 'modal-kit', Plugin::path( 'languages' ) );

		if ( $is_dashboard ) {
			wp_add_inline_script( $handle, 'window.modalKitDashboard = ' . wp_json_encode( self::data() ) . ';', 'before' );
		} else {
			wp_add_inline_script( $handle, 'window.modalKitProPreview = ' . wp_json_encode( self::preview_data( self::PRO_PAGES[ $slug ] ) ) . ';', 'before' );
		}
	}

	/**
	 * What a Pro preview page needs: links only, no numbers.
	 *
	 * @param string $page results, tests or submissions.
	 * @return array<string, string>
	 */
	public static function preview_data( $page ) {
		return array(
			'page'        => $page,
			'proUrl'      => Upsell::PRO_URL,
			'compareUrl'  => Upsell::SITE_URL . 'free-vs-pro/',
			'accountUrl'  => Upsell::ACCOUNT_URL,
			'formsUrl'    => Upsell::SITE_URL . 'forms/',
			'learnUrl'    => Upsell::PRO_URL . '#features',
			'dashboard'   => self::url(),
			'allModalUrl' => admin_url( self::parent() ),
		);
	}

	/**
	 * Whether anything has been published, given a trigger, and so on: the
	 * checklist's steps.
	 *
	 * @return array{hidden: bool, steps: array<int, array<string, mixed>>}
	 */
	private static function checklist() {
		$latest = get_posts(
			array(
				'post_type'      => PostType::NAME,
				'post_status'    => array( 'publish', 'future', 'draft', 'pending', 'private' ),
				'posts_per_page' => 20,
				'orderby'        => 'modified',
				'order'          => 'DESC',
				'no_found_rows'  => true,
			)
		);

		$triggered = false;
		$published = false;

		foreach ( $latest as $post ) {
			if ( array() !== (array) Meta::get( $post->ID, 'triggers' ) ) {
				$triggered = true;
			}

			if ( 'publish' === $post->post_status ) {
				$published = true;
			}
		}

		$display = Settings::get( 'display' );
		$general = Settings::get( 'general' );
		$setup   = (bool) get_option( Wizard::DONE );
		$styled  = $setup || false !== get_option( Settings::PREFIX . 'display' );
		$edit    = $latest ? (string) get_edit_post_link( $latest[0]->ID, 'raw' ) : '';
		$new     = admin_url( 'post-new.php?post_type=' . PostType::NAME );
		$limit   = (int) $general['autoOpenLimit'];

		$steps = array(
			array(
				'id'      => 'setup',
				'done'    => $setup,
				'title'   => __( 'Run setup', 'modal-kit' ),
				'text'    => $setup
					/* translators: 1: theme name, 2: style name, 3: frequency, e.g. "at most 1 automatic open per page". */
					? sprintf( __( 'Theme %1$s detected · style %2$s · %3$s', 'modal-kit' ), wp_get_theme()->get( 'Name' ), self::style_label( (string) $display['defaultStyle'] ), self::frequency( $limit, false ) )
					: __( 'Pick a style and how often modals may open. It takes a minute.', 'modal-kit' ),
				'actions' => current_user_can( 'manage_options' ) ? array(
					array(
						'label' => __( 'Run setup', 'modal-kit' ),
						'url'   => Wizard::url(),
					),
				) : array(),
			),
			array(
				'id'      => 'style',
				'done'    => $styled,
				'title'   => __( 'Choose a default style', 'modal-kit' ),
				'text'    => $styled
					/* translators: %s: style name. */
					? sprintf( __( '%s. New modals start with it.', 'modal-kit' ), self::style_label( (string) $display['defaultStyle'] ) )
					: __( 'New modals start with it. You can change any modal’s style later.', 'modal-kit' ),
				'actions' => SettingsPage::can_manage() ? array(
					array(
						'label' => __( 'Choose a style', 'modal-kit' ),
						'url'   => SettingsPage::url( 'display' ),
					),
				) : array(),
			),
			array(
				'id'      => 'create',
				'done'    => (bool) $latest,
				'title'   => __( 'Create your first modal', 'modal-kit' ),
				'text'    => __( 'Start from a template made for your theme, or a blank modal.', 'modal-kit' ),
				'actions' => array(
					array(
						'label' => __( 'Browse templates', 'modal-kit' ),
						'url'   => $new,
					),
					array(
						'label' => __( 'Start blank', 'modal-kit' ),
						'url'   => add_query_arg( 'mk_pattern', 'blank', $new ),
					),
				),
			),
			array(
				'id'      => 'trigger',
				'done'    => $triggered,
				'title'   => __( 'Choose when and where it opens', 'modal-kit' ),
				'text'    => __( 'Pick a trigger and the pages it shows on.', 'modal-kit' ),
				'actions' => $edit ? array(
					array(
						'label' => __( 'Open your modal', 'modal-kit' ),
						'url'   => $edit,
					),
				) : array(),
			),
			array(
				'id'      => 'publish',
				'done'    => $published,
				'title'   => __( 'Publish', 'modal-kit' ),
				'text'    => __( 'Nothing shows to visitors until you publish.', 'modal-kit' ),
				'actions' => $edit ? array(
					array(
						'label' => __( 'Open your modal', 'modal-kit' ),
						'url'   => $edit,
					),
				) : array(),
			),
		);

		$layout = Layout::get( get_current_user_id() );
		$done   = count( array_filter( wp_list_pluck( $steps, 'done' ) ) );

		// It gets people to their first live modal; a site that has one
		// (including any upgrading from an earlier version) doesn't need it.
		$live = (int) ( wp_count_posts( PostType::NAME )->publish ?? 0 ) > 0;

		return array(
			'hidden' => ! empty( $layout['hideChecklist'] ) || $live || count( $steps ) === $done,
			'steps'  => $steps,
		);
	}

	/**
	 * A style's name.
	 *
	 * @param string $slug Style slug.
	 * @return string
	 */
	private static function style_label( $slug ) {
		$theme = array(
			'default'   => __( 'Native', 'modal-kit' ),
			'soft'      => __( 'Soft', 'modal-kit' ),
			'editorial' => __( 'Editorial', 'modal-kit' ),
		);

		if ( isset( $theme[ $slug ] ) ) {
			return $theme[ $slug ];
		}

		$style = Styles::get( $slug );

		return $style ? (string) $style['label'] : $theme['default'];
	}

	/**
	 * The automatic-open limit in words.
	 *
	 * @param int  $limit   Opens per page view (0 = no limit).
	 * @param bool $capital Start with a capital letter.
	 * @return string
	 */
	private static function frequency( $limit, $capital = true ) {
		if ( $limit <= 0 ) {
			return $capital ? __( 'No limit on automatic opens', 'modal-kit' ) : __( 'no limit on automatic opens', 'modal-kit' );
		}

		return $capital
			/* translators: %d: number of modals. */
			? sprintf( _n( 'At most %d modal opens by itself per page', 'At most %d modals open by themselves per page', $limit, 'modal-kit' ), $limit )
			/* translators: %d: number of modals. */
			: sprintf( _n( 'at most %d modal opens by itself per page', 'at most %d modals open by themselves per page', $limit, 'modal-kit' ), $limit );
	}

	/**
	 * Your setup's rows.
	 *
	 * @param bool $pro_rows Whether to add Pro's rows (without Pro).
	 * @return array<int, array<string, mixed>>
	 */
	private static function setup( $pro_rows ) {
		$display = Settings::get( 'display' );
		$general = Settings::get( 'general' );
		$a11y    = Settings::get( 'accessibility' );
		$manage  = SettingsPage::can_manage();

		$focus = array(
			'heading'      => __( 'Focus on the heading', 'modal-kit' ),
			'first-field'  => __( 'Focus on the first field', 'modal-kit' ),
			'first-button' => __( 'Focus on the first button', 'modal-kit' ),
			'close'        => __( 'Focus on the close button', 'modal-kit' ),
		);

		$parts = array( $focus[ $a11y['focus'] ] ?? $focus['heading'] );

		if ( ! empty( $a11y['inert'] ) ) {
			$parts[] = __( 'page behind can’t be reached', 'modal-kit' );
		}

		$parts[] = 'fade' === $a11y['reducedMotion'] ? __( 'reduced motion gets a fade', 'modal-kit' ) : __( 'no motion when reduced motion is asked for', 'modal-kit' );

		$rows = array(
			array(
				'id'    => 'theme',
				'done'  => true,
				'title' => __( 'Theme', 'modal-kit' ),
				'text'  => wp_get_theme()->get( 'Name' ) . ' · ' . ( wp_is_block_theme() ? __( 'block theme', 'modal-kit' ) : __( 'classic theme', 'modal-kit' ) ),
			),
			array(
				'id'     => 'style',
				'done'   => true,
				'title'  => __( 'Default style', 'modal-kit' ),
				'text'   => self::style_label( (string) $display['defaultStyle'] ),
				'action' => $manage ? __( 'Change', 'modal-kit' ) : '',
				'url'    => $manage ? SettingsPage::url( 'display' ) : '',
			),
			array(
				'id'    => 'frequency',
				'done'  => true,
				'title' => __( 'Frequency', 'modal-kit' ),
				'text'  => self::frequency( (int) $general['autoOpenLimit'] ),
			),
			array(
				'id'    => 'accessibility',
				'done'  => true,
				'title' => __( 'Accessibility', 'modal-kit' ),
				'text'  => implode( ' · ', $parts ),
			),
		);

		if ( $pro_rows && class_exists( 'WooCommerce' ) ) {
			$rows[] = array(
				'id'    => 'woocommerce',
				'done'  => false,
				'pro'   => true,
				'title' => __( 'WooCommerce', 'modal-kit' ),
				'text'  => __( 'Detected · Woo templates are in Pro', 'modal-kit' ),
			);
		}

		return $rows;
	}

	/**
	 * Four starters for the first-run state, one per kind.
	 *
	 * @return array<int, array<string, string>>
	 */
	private static function starters() {
		$categories = Patterns::categories();
		$picks      = array(
			'modal-kit-newsletter'   => array( 'modal-kit/monthly-letter', __( 'Centered dialog', 'modal-kit' ) ),
			'modal-kit-promo'        => array( 'modal-kit/discount-code', __( 'Split image', 'modal-kit' ) ),
			'modal-kit-exit'         => array( 'modal-kit/parting-gift', __( 'Full screen', 'modal-kit' ) ),
			'modal-kit-announcement' => array( 'modal-kit/event-announcement', __( 'Drawer', 'modal-kit' ) ),
		);
		$registry   = \WP_Block_Patterns_Registry::get_instance();
		$new        = admin_url( 'post-new.php?post_type=' . PostType::NAME );
		$starters   = array();

		foreach ( $picks as $category => $pick ) {
			if ( ! $registry->is_registered( $pick[0] ) || ! isset( $categories[ $category ] ) ) {
				continue;
			}

			$starters[] = array(
				'name'   => $pick[0],
				'title'  => (string) $categories[ $category ],
				'layout' => $pick[1],
				'kind'   => substr( $category, strlen( 'modal-kit-' ) ),
				'url'    => add_query_arg( 'mk_pattern', rawurlencode( $pick[0] ), $new ),
			);
		}

		return $starters;
	}

	/**
	 * What the app needs besides the numbers it fetches.
	 *
	 * @return array<string, mixed>
	 */
	public static function data() {
		$type     = get_post_type_object( PostType::NAME );
		$create   = $type && current_user_can( $type->cap->create_posts );
		$pro      = defined( 'MODAL_KIT_PRO_VERSION' );
		$listings = $pro ? array() : Upsell::listings( 'dashboard' );
		$new      = admin_url( 'post-new.php?post_type=' . PostType::NAME );

		$data = array(
			'version'     => MODAL_KIT_VERSION,
			'hasModals'   => self::has_modals(),
			'layout'      => (object) Layout::get( get_current_user_id() ),
			'tiles'       => Panels::default_tiles(),
			'maxTiles'    => Layout::MAX_TILES,
			'ranges'      => array_keys( Data::RANGES ),
			'counting'    => Usage::counting(),
			'checklist'   => self::checklist(),
			'setup'       => self::setup( (bool) $listings ),
			'starters'    => self::starters(),
			'colors'      => Wizard::colors(),
			'isProActive' => $pro,
			'proListings' => $listings,
			'dismissed'   => (object) Upsell::dismissed(),
			'pause'       => Pause::data(),
			'milestone'   => Milestones::current( get_current_user_id() ),
			'guides'      => (bool) Settings::value( 'dashboard_settings', 'guides' ),
			// phpcs:ignore WordPress.Security.NonceVerification.Recommended -- Opens the guide; changes nothing.
			'openGuide'   => isset( $_GET['guide'] ),
			'can'         => array(
				'create'   => $create,
				'settings' => SettingsPage::can_manage(),
			),
			'urls'        => array(
				'add'       => $new,
				'blank'     => add_query_arg( 'mk_pattern', 'blank', $new ),
				'list'      => admin_url( self::parent() ),
				'settings'  => SettingsPage::url(),
				'dashboard' => SettingsPage::url( 'dashboard' ),
				'results'   => self::pro_url( 'modal-kit-results' ),
				'pro'       => Upsell::PRO_URL,
				'templates' => Upsell::SITE_URL . 'templates/',
			),
		);

		/**
		 * Filters what the Dashboard app is given, for an add-on with its own
		 * tiles and panels (it can also add rows to `setup`).
		 *
		 * @param array<string, mixed> $data Data.
		 */
		return (array) apply_filters( 'modal_kit_dashboard_data', $data );
	}
}
