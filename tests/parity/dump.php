<?php
/**
 * Prints the site's stored data as JSON: every option (raw, as stored) and
 * every modal's post meta. `npm run parity:upgrade` (bin/visual.mjs) takes it
 * before and after an upgrade and compares the two.
 *
 * Command: `wp eval-file tests/parity/dump.php`.
 *
 * @package ModalKit
 */

// phpcs:disable WordPress.DB.DirectDatabaseQuery

defined( 'ABSPATH' ) || exit;

global $wpdb;

$modal_kit_dump = array(
	'options' => array(),
	'meta'    => array(),
	'posts'   => array(),
);

foreach ( $wpdb->get_results( "SELECT option_name, option_value FROM {$wpdb->options} ORDER BY option_name" ) as $modal_kit_dump_row ) {
	$modal_kit_dump['options'][ $modal_kit_dump_row->option_name ] = $modal_kit_dump_row->option_value;
}

foreach ( $wpdb->get_results( "SELECT p.ID, p.post_name, p.post_status, p.post_content, p.post_modified_gmt FROM {$wpdb->posts} p WHERE p.post_type = 'mk_modal' ORDER BY p.ID" ) as $modal_kit_dump_post ) {
	$modal_kit_dump['posts'][ $modal_kit_dump_post->ID ] = array(
		'slug'     => $modal_kit_dump_post->post_name,
		'status'   => $modal_kit_dump_post->post_status,
		'content'  => md5( $modal_kit_dump_post->post_content ),
		'modified' => $modal_kit_dump_post->post_modified_gmt,
	);
}

foreach ( $wpdb->get_results( "SELECT m.post_id, m.meta_key, m.meta_value FROM {$wpdb->postmeta} m JOIN {$wpdb->posts} p ON p.ID = m.post_id WHERE p.post_type = 'mk_modal' ORDER BY m.post_id, m.meta_key, m.meta_id" ) as $modal_kit_dump_meta ) {
	$modal_kit_dump['meta'][ $modal_kit_dump_meta->post_id . ':' . $modal_kit_dump_meta->meta_key ][] = $modal_kit_dump_meta->meta_value;
}

// Roles, decoded, so added capabilities show as such.
$modal_kit_dump['roles'] = array();

foreach ( wp_roles()->roles as $modal_kit_dump_role => $modal_kit_dump_data ) {
	$modal_kit_dump['roles'][ $modal_kit_dump_role ] = array_keys( array_filter( $modal_kit_dump_data['capabilities'] ) );
	sort( $modal_kit_dump['roles'][ $modal_kit_dump_role ] );
}

echo wp_json_encode( $modal_kit_dump, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES ) . "\n";
