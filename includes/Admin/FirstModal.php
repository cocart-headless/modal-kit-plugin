<?php
/**
 * All Modals before the first modal: one starter picked for the site.
 *
 * @package ModalKit
 */

namespace ModalKit\Admin;

use ModalKit\PostType;
use WP_Block_Patterns_Registry;

defined( 'ABSPATH' ) || exit;

/**
 * When a site has no modals yet, All Modals suggests one template in place
 * of the empty table: a newsletter sign-up when a newsletter plugin is
 * active, else a promotion when WooCommerce is, else an announcement. The
 * plugins are checked only on that screen.
 */
final class FirstModal {

	/**
	 * Newsletter plugins: plugin file => name.
	 */
	const NEWSLETTER_PLUGINS = array(
		'mailpoet/mailpoet.php'                 => 'MailPoet',
		'newsletter/plugin.php'                 => 'Newsletter',
		'mailchimp-for-wp/mailchimp-for-wp.php' => 'MC4WP',
		'mailin/sendinblue.php'                 => 'Brevo',
		'fluent-crm/fluent-crm.php'             => 'FluentCRM',
		'convertkit/wp-convertkit.php'          => 'Kit',
	);

	/**
	 * The template for each kind of start.
	 */
	const PATTERNS = array(
		'newsletter'   => 'modal-kit/monthly-letter',
		'promo'        => 'modal-kit/discount-code',
		'announcement' => 'modal-kit/event-announcement',
	);

	/**
	 * Whether this request shows the suggestion.
	 *
	 * @var bool
	 */
	private $showing = false;

	/**
	 * Registers hooks.
	 *
	 * @return void
	 */
	public function register_hooks() {
		add_action( 'load-edit.php', array( $this, 'load' ) );
	}

	/**
	 * On All Modals with no modals, swaps the empty table for the suggestion.
	 *
	 * @return void
	 */
	public function load() {
		$screen = get_current_screen();

		if ( ! $screen || PostType::NAME !== $screen->post_type || ! self::applies() ) {
			return;
		}

		$this->showing = true;

		add_filter( 'admin_body_class', array( $this, 'body_class' ) );
		add_action( 'manage_posts_extra_tablenav', array( $this, 'render' ) );
	}

	/**
	 * Whether the current person, on this view, should see the suggestion:
	 * they can add modals, the site has none (the bin aside), and they're not
	 * looking at the bin or searching.
	 *
	 * @return bool
	 */
	public static function applies() {
		$type = get_post_type_object( PostType::NAME );

		if ( ! $type || ! current_user_can( $type->cap->create_posts ) ) {
			return false;
		}

		// phpcs:disable WordPress.Security.NonceVerification.Recommended -- Read only, to pick the view.
		$status = isset( $_GET['post_status'] ) ? sanitize_key( wp_unslash( $_GET['post_status'] ) ) : '';
		$search = isset( $_GET['s'] ) ? sanitize_text_field( wp_unslash( $_GET['s'] ) ) : '';
		// phpcs:enable

		if ( 'trash' === $status || '' !== $search ) {
			return false;
		}

		return 0 === self::count();
	}

	/**
	 * How many modals the site has, in any status but the bin.
	 *
	 * @return int
	 */
	public static function count() {
		$counts = (array) wp_count_posts( PostType::NAME );

		unset( $counts['trash'], $counts['auto-draft'] );

		return (int) array_sum( array_map( 'intval', $counts ) );
	}

	/**
	 * The suggestion: kind, the plugin found ('' if none), the template's
	 * name, title and description, and its link.
	 *
	 * @return array{kind: string, plugin: string, pattern: string, title: string, description: string, url: string}
	 */
	public static function suggestion() {
		if ( ! function_exists( 'is_plugin_active' ) ) {
			require_once ABSPATH . 'wp-admin/includes/plugin.php';
		}

		$kind   = 'announcement';
		$plugin = '';

		/**
		 * Filters the newsletter plugins All Modals looks for when it suggests
		 * a first modal.
		 *
		 * @param array<string, string> $plugins Plugin file => name.
		 */
		$newsletters = (array) apply_filters( 'modal_kit_newsletter_plugins', self::NEWSLETTER_PLUGINS );

		foreach ( $newsletters as $file => $name ) {
			if ( is_plugin_active( (string) $file ) ) {
				$kind   = 'newsletter';
				$plugin = (string) $name;
				break;
			}
		}

		if ( '' === $plugin && is_plugin_active( 'woocommerce/woocommerce.php' ) ) {
			$kind   = 'promo';
			$plugin = 'WooCommerce';
		}

		$suggestion = array(
			'kind'    => $kind,
			'plugin'  => $plugin,
			'pattern' => self::PATTERNS[ $kind ],
		);

		/**
		 * Filters the first modal All Modals suggests.
		 *
		 * @param array{kind: string, plugin: string, pattern: string} $suggestion Kind (newsletter, promo or announcement), the plugin found, and the pattern's name.
		 */
		$suggestion = (array) apply_filters( 'modal_kit_first_modal', $suggestion );
		$pattern    = WP_Block_Patterns_Registry::get_instance()->get_registered( (string) ( $suggestion['pattern'] ?? '' ) );
		$kind       = (string) ( $suggestion['kind'] ?? 'announcement' );

		return array(
			'kind'        => isset( self::PATTERNS[ $kind ] ) ? $kind : 'announcement',
			'plugin'      => (string) ( $suggestion['plugin'] ?? '' ),
			'pattern'     => $pattern ? (string) $pattern['name'] : '',
			'title'       => $pattern ? (string) $pattern['title'] : '',
			'description' => $pattern ? (string) ( $pattern['description'] ?? '' ) : '',
			'url'         => $pattern ? add_query_arg( 'mk_pattern', rawurlencode( $pattern['name'] ), self::new_url() ) : '',
		);
	}

	/**
	 * Add New Modal's address.
	 *
	 * @return string
	 */
	private static function new_url() {
		return admin_url( 'post-new.php?post_type=' . PostType::NAME );
	}

	/**
	 * The sentence under the heading.
	 *
	 * @param array{kind: string, plugin: string} $suggestion Suggestion.
	 * @return string
	 */
	public static function sentence( array $suggestion ) {
		if ( 'newsletter' === $suggestion['kind'] && '' !== $suggestion['plugin'] ) {
			/* translators: %s: a newsletter plugin's name, such as MailPoet. */
			return sprintf( __( 'We found %s, so we’d start with a newsletter sign-up. It uses your theme’s colors and fonts.', 'modal-kit' ), $suggestion['plugin'] );
		}

		if ( 'promo' === $suggestion['kind'] && '' !== $suggestion['plugin'] ) {
			/* translators: %s: a shop plugin's name, such as WooCommerce. */
			return sprintf( __( 'We found %s, so we’d start with a promotion. It uses your theme’s colors and fonts.', 'modal-kit' ), $suggestion['plugin'] );
		}

		if ( 'newsletter' === $suggestion['kind'] ) {
			return __( 'We’d start with a newsletter sign-up. It uses your theme’s colors and fonts.', 'modal-kit' );
		}

		if ( 'promo' === $suggestion['kind'] ) {
			return __( 'We’d start with a promotion. It uses your theme’s colors and fonts.', 'modal-kit' );
		}

		return __( 'We’d start with an announcement. It uses your theme’s colors and fonts.', 'modal-kit' );
	}

	/**
	 * Marks the page, so the empty table and its controls are hidden.
	 *
	 * @param string $classes Body classes.
	 * @return string
	 */
	public function body_class( $classes ) {
		return $classes . ' modal-kit-list-empty';
	}

	/**
	 * Prints the suggestion above the (hidden) table.
	 *
	 * @param string $which top or bottom.
	 * @return void
	 */
	public function render( $which ) {
		if ( 'top' !== $which || ! $this->showing ) {
			return;
		}

		$this->showing = false;
		$suggestion    = self::suggestion();
		$new           = self::new_url();
		?>
		<section class="modal-kit-first" aria-labelledby="modal-kit-first-title">
			<span class="modal-kit-first__icon" aria-hidden="true"><span></span></span>
			<h2 id="modal-kit-first-title"><?php esc_html_e( 'Your first modal, picked for your site', 'modal-kit' ); ?></h2>
			<p class="modal-kit-first__lead"><?php echo esc_html( self::sentence( $suggestion ) ); ?></p>
			<?php if ( '' !== $suggestion['pattern'] ) : ?>
				<div class="modal-kit-first__pick">
					<span class="modal-kit-first__thumb modal-kit-first__thumb--<?php echo esc_attr( $suggestion['kind'] ); ?>" aria-hidden="true"><span></span><span></span></span>
					<span class="modal-kit-first__text">
						<strong><?php echo esc_html( $suggestion['title'] ); ?></strong>
						<?php if ( '' !== $suggestion['description'] ) : ?>
							<span><?php echo esc_html( $suggestion['description'] ); ?></span>
						<?php endif; ?>
					</span>
				</div>
			<?php endif; ?>
			<p class="modal-kit-first__actions">
				<?php if ( '' !== $suggestion['url'] ) : ?>
					<a class="button button-primary" href="<?php echo esc_url( $suggestion['url'] ); ?>"><?php esc_html_e( 'Use this template', 'modal-kit' ); ?></a>
				<?php endif; ?>
				<a class="button" href="<?php echo esc_url( $new ); ?>"><?php esc_html_e( 'Browse all templates', 'modal-kit' ); ?></a>
				<a class="modal-kit-first__blank" href="<?php echo esc_url( add_query_arg( 'mk_pattern', 'blank', $new ) ); ?>"><?php esc_html_e( 'Start blank', 'modal-kit' ); ?></a>
			</p>
		</section>
		<?php
	}
}
