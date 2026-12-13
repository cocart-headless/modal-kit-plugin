<?php
/**
 * Runs when Modal Kit is deleted. Data is only removed when "Delete all
 * modals and settings when the plugin is deleted" is on (Settings → Tools),
 * so deactivating or reinstalling never loses work. On a network, each site
 * decides for itself.
 *
 * @package ModalKit
 */

defined( 'WP_UNINSTALL_PLUGIN' ) || exit;

/**
 * Whether a plugin that requires this one is still installed. It reads the same
 * switch when it is deleted, which may be after this plugin (the Plugins screen
 * deletes in list order).
 *
 * @return bool
 */
function modal_kit_uninstall_has_add_on() {
	if ( ! function_exists( 'get_plugins' ) ) {
		require_once ABSPATH . 'wp-admin/includes/plugin.php';
	}

	foreach ( get_plugins() as $file => $data ) {
		$requires = array_map( 'trim', explode( ',', (string) ( $data['RequiresPlugins'] ?? '' ) ) );

		// In a bulk delete the list is cached, so check the plugin is still there.
		if ( in_array( 'modal-kit', $requires, true ) && file_exists( trailingslashit( WP_PLUGIN_DIR ) . $file ) ) {
			return true;
		}
	}

	return false;
}

/**
 * Removes the current site's update state, and its data if the site asked
 * for that.
 *
 * @return void
 */
function modal_kit_uninstall_site() {
	// Update state is only about the installed copy, so it always goes.
	delete_option( 'modal_kit_update_settings' );
	delete_option( 'modal_kit_auto_update' );
	delete_transient( 'modal_kit_update_info' );
	delete_transient( 'modal_kit_update_checked' );
	delete_transient( 'modal_kit_update_failed' );
	delete_transient( 'modal_kit_just_updated' );
	wp_clear_scheduled_hook( 'modal_kit_usage_prune' );
	wp_clear_scheduled_hook( 'modal_kit_health' );
	wp_clear_scheduled_hook( 'modal_kit_resume' );

	$tools = get_option( 'modal_kit_tools', array() );

	if ( empty( $tools['deleteOnUninstall'] ) ) {
		return;
	}

	$ids = get_posts(
		array(
			'post_type'      => 'mk_modal',
			'post_status'    => array_keys( get_post_stati() ),
			'posts_per_page' => -1,
			'fields'         => 'ids',
		)
	);

	foreach ( $ids as $id ) {
		wp_delete_post( $id, true );
	}

	foreach ( array( 'general', 'display', 'accessibility', 'pro', 'wizard_done', 'milestone_dismissed', 'user_styles', 'usage', 'health_settings', 'health', 'dashboard_settings', 'paused', 'milestones_reached', 'db_version' ) as $option ) {
		delete_option( 'modal_kit_' . $option );
	}

	// Usage counts.
	global $wpdb;
	$wpdb->query( $wpdb->prepare( 'DROP TABLE IF EXISTS %i', $wpdb->prefix . 'mk_stats_daily' ) ); // phpcs:ignore WordPress.DB.DirectDatabaseQuery, WordPress.DB.DirectDatabaseQuery.SchemaChange -- Removes the plugin's own table on uninstall.

	// Who can do what: the capabilities on this site's roles.
	foreach ( wp_roles()->role_objects as $role ) {
		foreach ( array( 'mk_view_dashboard', 'mk_edit_modals', 'mk_publish_modals', 'mk_pause_all', 'mk_manage_settings' ) as $cap ) {
			if ( $role->has_cap( $cap ) ) {
				$role->remove_cap( $cap );
			}
		}
	}

	// An add-on still to be deleted needs this, and removes it when it is.
	if ( ! modal_kit_uninstall_has_add_on() ) {
		delete_option( 'modal_kit_tools' );
	}
}

if ( is_multisite() ) {
	foreach ( get_sites(
		array(
			'fields' => 'ids',
			'number' => 0,
		)
	) as $modal_kit_site ) {
		switch_to_blog( $modal_kit_site );
		modal_kit_uninstall_site();
		restore_current_blog();
	}
} else {
	modal_kit_uninstall_site();
}

// Dismissed prompts and Dashboard layouts are only preferences, and users are shared across a network.
delete_metadata( 'user', 0, 'modal_kit_dismissed', '', true );
delete_metadata( 'user', 0, 'modal_kit_dashboard', '', true );
delete_metadata( 'user', 0, 'modal_kit_milestones', '', true );
delete_metadata( 'user', 0, 'modal_kit_widget', '', true );

/**
 * Takes Modal Kit's guides out of each person's saved editor preferences
 * (one meta row per site, as WordPress keys it by the site's table prefix).
 *
 * @return void
 */
function modal_kit_uninstall_preferences() {
	global $wpdb;

	$key   = $wpdb->get_blog_prefix() . 'persisted_preferences';
	$users = get_users(
		array(
			'meta_key' => $key, // phpcs:ignore WordPress.DB.SlowDBQuery.slow_db_query_meta_key -- Once, on uninstall.
			'fields'   => 'ID',
			'number'   => -1,
		)
	);

	foreach ( $users as $user_id ) {
		$preferences = get_user_meta( (int) $user_id, $key, true );

		if ( is_array( $preferences ) && isset( $preferences['modal-kit'] ) ) {
			unset( $preferences['modal-kit'] );
			update_user_meta( (int) $user_id, $key, $preferences );
		}
	}
}

if ( is_multisite() ) {
	foreach ( get_sites(
		array(
			'fields' => 'ids',
			'number' => 0,
		)
	) as $modal_kit_site ) {
		switch_to_blog( $modal_kit_site );
		modal_kit_uninstall_preferences();
		restore_current_blog();
	}
} else {
	modal_kit_uninstall_preferences();
}
