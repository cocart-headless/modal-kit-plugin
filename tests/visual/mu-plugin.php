<?php
/**
 * Plugin Name: Modal Kit visual fixture
 * Description: Fixture site only. Keeps every screen the same from one run to the next: no outside requests, no update badges or nags, the store open, and no redirects to setup screens.
 *
 * @package ModalKit
 */

defined( 'ABSPATH' ) || exit;

// Nothing leaves the site. Requests the e2e helpers answer locally (oEmbed,
// fake services) have already been answered when this runs.
add_filter(
	'pre_http_request',
	static function ( $pre, $args, $url ) {
		if ( false !== $pre ) {
			return $pre;
		}

		$host = (string) wp_parse_url( $url, PHP_URL_HOST );

		if ( in_array( $host, array( 'localhost', '127.0.0.1' ), true ) ) {
			return $pre;
		}

		return new WP_Error( 'modal_kit_visual_offline', 'The visual fixture site makes no outside requests.' );
	},
	PHP_INT_MAX,
	3
);

// YouTube embeds without asking YouTube: the video layout shows its
// click-to-load screen, as it does on a live site.
add_filter(
	'pre_oembed_result',
	static function ( $result, $url ) {
		if ( preg_match( '#(?:youtu\.be/|youtube\.com/watch\?v=)([\w-]+)#', $url, $match ) ) {
			return '<iframe title="Fixture video" width="640" height="360" src="https://www.youtube.com/embed/' . esc_attr( $match[1] ) . '?feature=oembed" frameborder="0" allowfullscreen></iframe>';
		}

		return $result;
	},
	10,
	2
);

// No update checks, badges or nags: they would depend on when a screen loads.
foreach ( array( 'update_core', 'update_plugins', 'update_themes' ) as $modal_kit_visual_transient ) {
	add_filter(
		'pre_site_transient_' . $modal_kit_visual_transient,
		static function () {
			return (object) array(
				'last_checked'    => time(),
				'updates'         => array(),
				'response'        => array(),
				'no_update'       => array(),
				'translations'    => array(),
				'version_checked' => get_bloginfo( 'version' ),
			);
		}
	);
}
add_filter( 'automatic_updater_disabled', '__return_true' );
add_filter( 'wp_is_application_passwords_available', '__return_false' );
add_action(
	'admin_init',
	static function () {
		remove_action( 'admin_notices', 'update_nag', 3 );
		remove_action( 'network_admin_notices', 'update_nag', 3 );
		remove_action( 'admin_notices', 'maintenance_nag', 10 );
	}
);

// The Site Health widget and the events and news feed change on their own.
add_action(
	'wp_dashboard_setup',
	static function () {
		remove_meta_box( 'dashboard_site_health', 'dashboard', 'normal' );
		remove_meta_box( 'dashboard_primary', 'dashboard', 'side' );
	},
	PHP_INT_MAX
);

// WooCommerce: the store is open and never sends anyone to its onboarding,
// and its admin notices and marketing stay out of the screens.
add_filter(
	'pre_option_woocommerce_coming_soon',
	static function () {
		return 'no';
	}
);
add_filter( 'woocommerce_enable_setup_wizard', '__return_false' );
add_filter( 'woocommerce_prevent_automatic_wizard_redirect', '__return_true' );
add_filter( 'woocommerce_show_admin_notice', '__return_false' );
add_filter( 'woocommerce_allow_marketplace_suggestions', '__return_false' );
add_filter( 'woocommerce_admin_disabled', '__return_true' );
add_filter( 'woocommerce_helper_suppress_admin_notices', '__return_true' );

// Modal Kit's setup wizard redirect after activation.
add_filter(
	'pre_option_modal_kit_wizard_done',
	static function () {
		return '1';
	}
);

// A new draft is dated 09:00 UTC on the day of the run: an hour before the
// screens' clock (tests/visual/screens.js), whatever time the run starts, so
// the editor says "Last edited an hour ago" and offers Publish, not Schedule.
add_filter(
	'wp_insert_post_data',
	static function ( $data ) {
		if ( 'auto-draft' === ( $data['post_status'] ?? '' ) ) {
			$gmt                       = gmdate( 'Y-m-d' ) . ' 09:00:00';
			$data['post_date']         = get_date_from_gmt( $gmt );
			$data['post_modified']     = $data['post_date'];
			$data['post_modified_gmt'] = $gmt;
		}

		return $data;
	}
);

// Modal Kit's guides count as seen unless a test says otherwise, so they
// don't cover the screens in every other shot.
add_filter(
	'get_user_metadata',
	static function ( $value, $user_id, $meta_key ) {
		static $reading = false;
		global $wpdb;

		if ( $reading || $wpdb->get_blog_prefix() . 'persisted_preferences' !== $meta_key ) {
			return $value;
		}

		$reading     = true;
		$preferences = get_user_meta( $user_id, $meta_key, true );
		$reading     = false;
		$preferences = is_array( $preferences ) ? $preferences : array();
		$guides      = isset( $preferences['modal-kit'] ) && is_array( $preferences['modal-kit'] ) ? $preferences['modal-kit'] : array();

		foreach ( array( 'dashboardGuide', 'editorGuide', 'proGuide' ) as $key ) {
			if ( ! array_key_exists( $key, $guides ) ) {
				$guides[ $key ] = true;
			}
		}

		$preferences['modal-kit'] = $guides;

		if ( ! isset( $preferences['_modified'] ) ) {
			$preferences['_modified'] = gmdate( 'c', 0 );
		}

		return array( $preferences );
	},
	10,
	3
);

// No milestone notices: the first modal published would put one above the
// Dashboard in every shot after it.
add_filter( 'modal_kit_milestone', '__return_null', PHP_INT_MAX );
