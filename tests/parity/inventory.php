<?php
/**
 * Lists everything Modal Kit and Modal Kit Pro offer that a site, another
 * plugin or a person can rely on, as JSON on standard output: options and
 * their defaults, REST routes, hooks fired, blocks, shortcodes, post types
 * and registered meta, admin pages, capabilities and what each role may do,
 * cron hooks, WP-CLI commands and database tables.
 *
 * Run on the visual fixture site as an admin request, so admin-only parts
 * register:
 *
 *   wp --exec="define( 'WP_ADMIN', true );" eval-file tests/parity/inventory.php
 *
 * `npm run parity` (bin/visual.mjs) compares the result with
 * tests/parity/1.0.2.json.
 *
 * @package ModalKit
 */

// phpcs:disable WordPress.DB.DirectDatabaseQuery, WordPress.WP.AlternativeFunctions, WordPress.WP.GlobalVariablesOverride

defined( 'ABSPATH' ) || exit;

global $wpdb, $menu, $submenu, $_registered_pages, $shortcode_tags, $wp_meta_keys, $_wp_submenu_nopriv, $_wp_menu_nopriv;

/**
 * Sorts arrays by key, all the way down, so the output is stable.
 *
 * @param mixed $value Value.
 * @return mixed
 */
function modal_kit_inventory_sort( $value ) {
	if ( ! is_array( $value ) ) {
		return $value;
	}

	if ( ! wp_is_numeric_array( $value ) ) {
		ksort( $value );
	}

	return array_map( 'modal_kit_inventory_sort', $value );
}

/**
 * The plugins' folders.
 *
 * @return array<string, string>
 */
function modal_kit_inventory_plugins() {
	$plugins = array();

	foreach ( array( 'modal-kit', 'modal-kit-pro' ) as $slug ) {
		$dir = WP_PLUGIN_DIR . '/' . $slug;

		if ( is_dir( $dir ) && is_plugin_active( $slug . '/' . $slug . '.php' ) ) {
			$plugins[ $slug ] = realpath( $dir );
		}
	}

	return $plugins;
}

/**
 * Files under a folder with one of the extensions, skipping dependencies
 * and tests.
 *
 * @param string   $dir        Folder.
 * @param string[] $extensions Extensions.
 * @return string[]
 */
function modal_kit_inventory_files( $dir, $extensions ) {
	$files    = array();
	$iterator = new RecursiveIteratorIterator(
		new RecursiveCallbackFilterIterator(
			new RecursiveDirectoryIterator( $dir, FilesystemIterator::SKIP_DOTS ),
			static function ( $file ) {
				return ! in_array( $file->getFilename(), array( 'node_modules', 'vendor', 'tests', 'bin', 'artifacts', 'releases', '.git', 'src' ), true );
			}
		)
	);

	foreach ( $iterator as $file ) {
		if ( in_array( strtolower( $file->getExtension() ), $extensions, true ) ) {
			$files[] = $file->getPathname();
		}
	}

	sort( $files );

	return $files;
}

/**
 * The names a pattern finds in the plugins' files. A name built from a
 * variable (`'modal_kit_' . $tab`) is listed as its literal start plus `*`.
 *
 * @param string   $pattern    Regex with the name in group 1 and an optional dynamic tail in group 2.
 * @param string[] $extensions File extensions.
 * @return array<string, string[]> Name => plugins.
 */
function modal_kit_inventory_scan( $pattern, $extensions ) {
	$found = array();

	foreach ( modal_kit_inventory_plugins() as $slug => $dir ) {
		foreach ( modal_kit_inventory_files( $dir, $extensions ) as $file ) {
			if ( preg_match_all( $pattern, (string) file_get_contents( $file ), $matches, PREG_SET_ORDER ) ) {
				foreach ( $matches as $match ) {
					$name             = $match[1] . ( ! empty( $match[2] ) ? '*' : '' );
					$found[ $name ][] = $slug;
				}
			}
		}
	}

	foreach ( $found as $name => $slugs ) {
		$found[ $name ] = array_values( array_unique( $slugs ) );
	}

	ksort( $found );

	return $found;
}

$modal_kit_inventory = array();

// Versions.
foreach ( modal_kit_inventory_plugins() as $modal_kit_inventory_slug => $modal_kit_inventory_dir ) {
	$modal_kit_inventory['versions'][ $modal_kit_inventory_slug ] = get_file_data( $modal_kit_inventory_dir . '/' . $modal_kit_inventory_slug . '.php', array( 'Version' => 'Version' ) )['Version'];
}

// The admin side: menus and pages (admin hooks only register in admin requests).
wp_set_current_user( (int) get_user_by( 'login', 'admin' )->ID );
require_once ABSPATH . 'wp-admin/includes/admin.php';
set_current_screen( 'dashboard' );
$menu               = array();
$submenu            = array();
$_wp_submenu_nopriv = array();
$_wp_menu_nopriv    = array();
require ABSPATH . 'wp-admin/menu.php';

// Options registered with the Settings API, and their defaults.
foreach ( get_registered_settings() as $modal_kit_inventory_name => $modal_kit_inventory_setting ) {
	if ( 0 !== strpos( $modal_kit_inventory_name, 'modal_kit' ) ) {
		continue;
	}

	$modal_kit_inventory['settings'][ $modal_kit_inventory_name ] = array(
		'group'   => $modal_kit_inventory_setting['group'],
		'type'    => $modal_kit_inventory_setting['type'],
		'default' => $modal_kit_inventory_setting['default'],
		'rest'    => ! empty( $modal_kit_inventory_setting['show_in_rest'] ),
	);
}

// Every option the code names, and those the site holds after activation.
$modal_kit_inventory['optionNames']   = array_keys( modal_kit_inventory_scan( "/(?:get|update|add|delete)_(?:site_)?option\\(\\s*'(modal_kit[a-z0-9_]*)'(\\s*\\.)?/", array( 'php' ) ) );
$modal_kit_inventory['optionsStored'] = $wpdb->get_col( "SELECT option_name FROM {$wpdb->options} WHERE option_name LIKE 'modal\\_kit%' ORDER BY option_name" );

// REST routes in the plugins' namespaces, with methods and arguments, and
// what each role gets from each permission check.
$modal_kit_inventory_users = array( 'administrator' => get_user_by( 'login', 'admin' ) );

foreach ( array( 'editor', 'author', 'contributor', 'subscriber', 'shop_manager' ) as $modal_kit_inventory_role ) {
	$modal_kit_inventory_found = get_users(
		array(
			'role'   => $modal_kit_inventory_role,
			'number' => 1,
		)
	);

	if ( $modal_kit_inventory_found ) {
		$modal_kit_inventory_users[ $modal_kit_inventory_role ] = $modal_kit_inventory_found[0];
	}
}

$modal_kit_inventory_users['visitor'] = null;

foreach ( rest_get_server()->get_routes() as $modal_kit_inventory_route => $modal_kit_inventory_handlers ) {
	if ( ! preg_match( '#^/modal-kit(-pro)?/v1#', $modal_kit_inventory_route ) ) {
		continue;
	}

	foreach ( $modal_kit_inventory_handlers as $modal_kit_inventory_handler ) {
		foreach ( array_keys( $modal_kit_inventory_handler['methods'] ) as $modal_kit_inventory_method ) {
			$modal_kit_inventory_key   = $modal_kit_inventory_method . ' ' . $modal_kit_inventory_route;
			$modal_kit_inventory_allow = array();

			// Routes with parameters in the path are checked without them.
			if ( false === strpos( $modal_kit_inventory_route, '(?P<' ) && isset( $modal_kit_inventory_handler['permission_callback'] ) && is_callable( $modal_kit_inventory_handler['permission_callback'] ) ) {
				foreach ( $modal_kit_inventory_users as $modal_kit_inventory_role => $modal_kit_inventory_user ) {
					wp_set_current_user( $modal_kit_inventory_user ? $modal_kit_inventory_user->ID : 0 );
					$modal_kit_inventory_request = new WP_REST_Request( $modal_kit_inventory_method, $modal_kit_inventory_route );

					try {
						$modal_kit_inventory_result = call_user_func( $modal_kit_inventory_handler['permission_callback'], $modal_kit_inventory_request );
					} catch ( Throwable $modal_kit_inventory_error ) {
						$modal_kit_inventory_result = 'error';
					}

					$modal_kit_inventory_allow[ $modal_kit_inventory_role ] = true === $modal_kit_inventory_result;
				}
			}

			$modal_kit_inventory['rest'][ $modal_kit_inventory_key ] = array(
				'args'  => array_keys( (array) ( $modal_kit_inventory_handler['args'] ?? array() ) ),
				'allow' => $modal_kit_inventory_allow,
			);
		}
	}
}

wp_set_current_user( (int) get_user_by( 'login', 'admin' )->ID );

// Hooks the plugins fire, from their PHP and built scripts.
$modal_kit_inventory['actions']   = modal_kit_inventory_scan( "/do_action(?:_ref_array)?\\(\\s*'([a-z0-9_]+)'(\\s*\\.)?/", array( 'php' ) );
$modal_kit_inventory['filters']   = modal_kit_inventory_scan( "/apply_filters(?:_ref_array)?\\(\\s*'([a-z0-9_]+)'(\\s*\\.)?/", array( 'php' ) );
$modal_kit_inventory['jsFilters'] = modal_kit_inventory_scan( '/applyFilters\)?\(\s*["\'`]([A-Za-z0-9_.\/-]+)["\'`]()/', array( 'js' ) );
$modal_kit_inventory['jsActions'] = modal_kit_inventory_scan( '/doAction\)?\(\s*["\'`]([A-Za-z0-9_.\/-]+)["\'`]()/', array( 'js' ) );
$modal_kit_inventory['domEvents'] = modal_kit_inventory_scan( '/["\'`](modal-kit(?:-pro)?:[a-z0-9-]+)["\'`]()/', array( 'js' ) );

// Blocks and their attributes.
foreach ( WP_Block_Type_Registry::get_instance()->get_all_registered() as $modal_kit_inventory_name => $modal_kit_inventory_block ) {
	if ( 0 !== strpos( $modal_kit_inventory_name, 'modal-kit/' ) ) {
		continue;
	}

	$modal_kit_inventory_attributes = array();

	foreach ( (array) $modal_kit_inventory_block->attributes as $modal_kit_inventory_attribute => $modal_kit_inventory_spec ) {
		// Block supports add their own attributes; those belong to WordPress.
		if ( in_array( $modal_kit_inventory_attribute, array( 'lock', 'metadata', 'className', 'style', 'anchor', 'align', 'backgroundColor', 'textColor', 'gradient', 'fontSize', 'fontFamily', 'borderColor', 'layout' ), true ) ) {
			continue;
		}

		$modal_kit_inventory_attributes[ $modal_kit_inventory_attribute ] = array(
			'type'    => $modal_kit_inventory_spec['type'] ?? null,
			'default' => $modal_kit_inventory_spec['default'] ?? null,
		);
	}

	$modal_kit_inventory['blocks'][ $modal_kit_inventory_name ] = array(
		'attributes' => $modal_kit_inventory_attributes,
		'parent'     => $modal_kit_inventory_block->parent,
		'ancestor'   => $modal_kit_inventory_block->ancestor,
		'dynamic'    => $modal_kit_inventory_block->is_dynamic(),
	);
}

// Block styles registered on the plugins' blocks.
foreach ( WP_Block_Styles_Registry::get_instance()->get_all_registered() as $modal_kit_inventory_name => $modal_kit_inventory_styles ) {
	if ( 0 === strpos( $modal_kit_inventory_name, 'modal-kit/' ) ) {
		$modal_kit_inventory['blockStyles'][ $modal_kit_inventory_name ] = array_keys( $modal_kit_inventory_styles );
	}
}

// Shortcodes with a Modal Kit callback.
foreach ( $shortcode_tags as $modal_kit_inventory_tag => $modal_kit_inventory_callback ) {
	$modal_kit_inventory_owner = is_array( $modal_kit_inventory_callback ) ? ( is_object( $modal_kit_inventory_callback[0] ) ? get_class( $modal_kit_inventory_callback[0] ) : (string) $modal_kit_inventory_callback[0] ) : ( is_string( $modal_kit_inventory_callback ) ? $modal_kit_inventory_callback : '' );

	if ( 0 === strpos( ltrim( $modal_kit_inventory_owner, '\\' ), 'ModalKit' ) || 0 === strpos( $modal_kit_inventory_tag, 'modal' ) ) {
		$modal_kit_inventory['shortcodes'][] = $modal_kit_inventory_tag;
	}
}

// Post types, their capabilities and meta.
$modal_kit_inventory_type = get_post_type_object( 'mk_modal' );

if ( $modal_kit_inventory_type ) {
	$modal_kit_inventory['postTypes']['mk_modal'] = array(
		'cap'          => (array) $modal_kit_inventory_type->cap,
		'show_in_rest' => $modal_kit_inventory_type->show_in_rest,
		'rest_base'    => $modal_kit_inventory_type->rest_base,
		'supports'     => array_keys( get_all_post_type_supports( 'mk_modal' ) ),
		'public'       => $modal_kit_inventory_type->public,
		'show_ui'      => $modal_kit_inventory_type->show_ui,
	);
}

foreach ( (array) $wp_meta_keys as $modal_kit_inventory_object => $modal_kit_inventory_subtypes ) {
	foreach ( $modal_kit_inventory_subtypes as $modal_kit_inventory_subtype => $modal_kit_inventory_keys ) {
		foreach ( $modal_kit_inventory_keys as $modal_kit_inventory_key => $modal_kit_inventory_args ) {
			if ( 'mk_modal' !== $modal_kit_inventory_subtype && false === strpos( $modal_kit_inventory_key, 'modal_kit' ) ) {
				continue;
			}

			$modal_kit_inventory['meta'][ $modal_kit_inventory_object . ':' . ( $modal_kit_inventory_subtype ? $modal_kit_inventory_subtype : '*' ) . ':' . $modal_kit_inventory_key ] = array(
				'type'    => $modal_kit_inventory_args['type'],
				'single'  => $modal_kit_inventory_args['single'],
				'default' => $modal_kit_inventory_args['default'] ?? null,
				'rest'    => ! empty( $modal_kit_inventory_args['show_in_rest'] ),
			);
		}
	}
}

// Admin pages under the Modal Kit menu and the hidden ones, with their capability.
foreach ( (array) ( $submenu['edit.php?post_type=mk_modal'] ?? array() ) as $modal_kit_inventory_item ) {
	$modal_kit_inventory['adminPages'][ $modal_kit_inventory_item[2] ] = array(
		'capability' => $modal_kit_inventory_item[1],
		'title'      => wp_strip_all_tags( $modal_kit_inventory_item[0] ),
	);
}

foreach ( array_keys( (array) $_registered_pages ) as $modal_kit_inventory_hook ) {
	if ( false !== strpos( $modal_kit_inventory_hook, 'modal-kit' ) ) {
		$modal_kit_inventory['registeredPages'][] = $modal_kit_inventory_hook;
	}
}

// What each role may do with modals and the plugins' screens.
$modal_kit_inventory_others = wp_insert_post(
	array(
		'post_type'   => 'mk_modal',
		'post_status' => 'draft',
		'post_title'  => 'Inventory draft',
		'post_author' => get_user_by( 'login', 'admin' )->ID,
	)
);
$modal_kit_inventory_live   = wp_insert_post(
	array(
		'post_type'   => 'mk_modal',
		'post_status' => 'publish',
		'post_title'  => 'Inventory live',
		'post_author' => get_user_by( 'login', 'admin' )->ID,
	)
);

foreach ( $modal_kit_inventory_users as $modal_kit_inventory_role => $modal_kit_inventory_user ) {
	if ( ! $modal_kit_inventory_user ) {
		continue;
	}

	$modal_kit_inventory_own = wp_insert_post(
		array(
			'post_type'   => 'mk_modal',
			'post_status' => 'draft',
			'post_title'  => 'Inventory own',
			'post_author' => $modal_kit_inventory_user->ID,
		)
	);
	$modal_kit_inventory_can = array();

	foreach ( (array) $modal_kit_inventory_type->cap as $modal_kit_inventory_name => $modal_kit_inventory_cap ) {
		$modal_kit_inventory_can[ 'type:' . $modal_kit_inventory_name ] = user_can( $modal_kit_inventory_user, $modal_kit_inventory_cap );
	}

	foreach ( array( 'edit_post', 'delete_post', 'publish_post', 'read_post' ) as $modal_kit_inventory_meta_cap ) {
		$modal_kit_inventory_can[ $modal_kit_inventory_meta_cap . ':own-draft' ]    = user_can( $modal_kit_inventory_user, $modal_kit_inventory_meta_cap, $modal_kit_inventory_own );
		$modal_kit_inventory_can[ $modal_kit_inventory_meta_cap . ':others-draft' ] = user_can( $modal_kit_inventory_user, $modal_kit_inventory_meta_cap, $modal_kit_inventory_others );
		$modal_kit_inventory_can[ $modal_kit_inventory_meta_cap . ':live' ]         = user_can( $modal_kit_inventory_user, $modal_kit_inventory_meta_cap, $modal_kit_inventory_live );
	}

	foreach ( (array) ( $modal_kit_inventory['adminPages'] ?? array() ) as $modal_kit_inventory_slug => $modal_kit_inventory_page ) {
		$modal_kit_inventory_can[ 'page:' . $modal_kit_inventory_slug ] = user_can( $modal_kit_inventory_user, $modal_kit_inventory_page['capability'] );
	}

	$modal_kit_inventory['roles'][ $modal_kit_inventory_role ] = $modal_kit_inventory_can;
	wp_delete_post( $modal_kit_inventory_own, true );
}

wp_delete_post( $modal_kit_inventory_others, true );
wp_delete_post( $modal_kit_inventory_live, true );

// Capabilities the plugins add to roles.
foreach ( wp_roles()->roles as $modal_kit_inventory_role => $modal_kit_inventory_data ) {
	foreach ( array_keys( array_filter( $modal_kit_inventory_data['capabilities'] ) ) as $modal_kit_inventory_cap ) {
		if ( 0 === strpos( $modal_kit_inventory_cap, 'mk_' ) || false !== strpos( $modal_kit_inventory_cap, 'modal_kit' ) ) {
			$modal_kit_inventory['roleCaps'][ $modal_kit_inventory_role ][] = $modal_kit_inventory_cap;
		}
	}
}

// Cron: hooks scheduled now, and every hook the code schedules.
foreach ( (array) _get_cron_array() as $modal_kit_inventory_events ) {
	foreach ( array_keys( $modal_kit_inventory_events ) as $modal_kit_inventory_hook ) {
		if ( 0 === strpos( $modal_kit_inventory_hook, 'modal_kit' ) ) {
			$modal_kit_inventory['cronScheduled'][] = $modal_kit_inventory_hook;
		}
	}
}

$modal_kit_inventory['cronScheduled'] = array_values( array_unique( $modal_kit_inventory['cronScheduled'] ?? array() ) );
sort( $modal_kit_inventory['cronScheduled'] );
$modal_kit_inventory['cronHooks'] = array_keys( modal_kit_inventory_scan( "/wp_schedule_(?:single_)?event\\([^;]*?'(modal_kit[a-z0-9_]*)'()/", array( 'php' ) ) );

// WP-CLI commands.
$modal_kit_inventory['cli'] = array_keys( modal_kit_inventory_scan( "/WP_CLI::add_command\\(\\s*'([^']+)'()/", array( 'php' ) ) );

// Database tables and their columns.
foreach ( $wpdb->get_col( $wpdb->prepare( 'SHOW TABLES LIKE %s', $wpdb->esc_like( $wpdb->prefix ) . '%' ) ) as $modal_kit_inventory_table ) {
	$modal_kit_inventory_short = substr( $modal_kit_inventory_table, strlen( $wpdb->prefix ) );

	if ( 0 === strpos( $modal_kit_inventory_short, 'modal_kit' ) || 0 === strpos( $modal_kit_inventory_short, 'mk_' ) ) {
		$modal_kit_inventory['tables'][ $modal_kit_inventory_short ] = $wpdb->get_col( $wpdb->prepare( 'SHOW COLUMNS FROM %i', $modal_kit_inventory_table ) );
	}
}

echo wp_json_encode( modal_kit_inventory_sort( $modal_kit_inventory ), JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES ) . "\n";
