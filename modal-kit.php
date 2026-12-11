<?php
/**
 * Plugin Name:       Modal Kit
 * Plugin URI:        https://modalkitwp.com/
 * Description:       Modals made of blocks: popups, slide-ins, bars, drawers, full-screen takeovers, bottom sheets and inline panels, built with core blocks.
 * Version:           1.1.0
 * Requires at least: 6.8
 * Requires PHP:      7.4
 * Author:            CoCart Headless, LLC
 * Author URI:        https://modalkitwp.com/
 * License:           GPL-2.0-or-later
 * License URI:       https://www.gnu.org/licenses/gpl-2.0.html
 * Text Domain:       modal-kit
 * Update URI:        https://modalkitwp.com/
 *
 * @package ModalKit
 */

defined( 'ABSPATH' ) || exit;

define( 'MODAL_KIT_VERSION', '1.1.0' );
// The version of the stored data: the upgrade routine runs while a site's is older.
define( 'MODAL_KIT_DB_VERSION', '1.1.0' );
define( 'MODAL_KIT_FILE', __FILE__ );
define( 'MODAL_KIT_PATH', plugin_dir_path( __FILE__ ) );
define( 'MODAL_KIT_URL', plugin_dir_url( __FILE__ ) );

require_once MODAL_KIT_PATH . 'includes/autoload.php';

register_activation_hook( __FILE__, array( 'ModalKit\Wizard', 'activate' ) );
register_activation_hook( __FILE__, array( 'ModalKit\Upgrade\Runner', 'activate' ) );
register_deactivation_hook( __FILE__, array( 'ModalKit\Usage', 'deactivate' ) );
register_deactivation_hook( __FILE__, array( 'ModalKit\Health\Runner', 'deactivate' ) );
register_deactivation_hook( __FILE__, array( 'ModalKit\Pause', 'deactivate' ) );

ModalKit\Plugin::instance()->boot();
