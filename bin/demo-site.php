<?php
/**
 * Tidies the Playground demo after bin/demos.php has run: removes the
 * plugins and sample content WordPress ships with, and gives a block theme
 * Modal Kit's logo, a menu and a footer for the demo.
 *
 * `npm run blueprint` embeds it in the demo's blueprint. Never run on a real
 * site: it deletes the sample page and post.
 *
 * @package ModalKit
 */

// phpcs:disable WordPress.NamingConventions.PrefixAllGlobals -- A Playground script, not plugin code.

defined( 'ABSPATH' ) || exit;

if ( ! defined( 'MODAL_KIT_DEMO_SITE' ) ) {
	return;
}

require_once ABSPATH . 'wp-admin/includes/plugin.php';
require_once ABSPATH . 'wp-admin/includes/file.php';

// The demos plugin gives this site its own WordPress dashboard.
update_option( 'modal_kit_demo_site', 1 );

// Leira Letter Avatar only draws its letters once it's the default avatar.
if ( is_plugin_active( 'leira-letter-avatar/leira-letter-avatar.php' ) ) {
	update_option( 'avatar_default', 'leira_letter_avatar' );
}

// WordPress's own sample plugins.
$samples = array_values( array_intersect( array( 'hello.php', 'hello-dolly/hello.php', 'akismet/akismet.php' ), array_keys( get_plugins() ) ) );

if ( $samples ) {
	deactivate_plugins( $samples, true );
	delete_plugins( $samples );
}

// The sample page sits in the header menu; the demos have their own pages.
foreach ( array( 'sample-page' => 'page', 'hello-world' => 'post' ) as $slug => $type ) {
	$sample = get_page_by_path( $slug, OBJECT, $type );

	if ( $sample ) {
		wp_delete_post( $sample->ID, true );
	}
}

if ( ! wp_is_block_theme() ) {
	return;
}

$index    = get_page_by_path( 'modal-kit-demos' );
$together = get_page_by_path( 'modal-kit-demos/all-at-once' );
$styles   = get_page_by_path( 'modal-kit-demos/styles' );
$shop     = function_exists( 'wc_get_page_id' ) && wc_get_page_id( 'shop' ) > 0 ? get_permalink( wc_get_page_id( 'shop' ) ) : '';
$cart     = function_exists( 'wc_get_page_id' ) && wc_get_page_id( 'cart' ) > 0 ? get_permalink( wc_get_page_id( 'cart' ) ) : '';
$pro      = class_exists( '\ModalKit\Pro\Plugin' );
$modals   = admin_url( 'edit.php?post_type=mk_modal' );
$settings = admin_url( 'edit.php?post_type=mk_modal&page=' . \ModalKit\Admin\SettingsPage::SLUG );
$uploads  = wp_upload_dir();
$art      = $uploads['baseurl'] . '/modal-kit-demo/';

/**
 * A Navigation link block.
 *
 * @param string $label    Label.
 * @param string $url      Address.
 * @param bool   $external Opens in a new tab, out of the demo.
 */
$item = static function ( $label, $url, $external = false ) {
	$attrs = array(
		'label' => $label,
		'url'   => $url,
	);

	if ( $external ) {
		$attrs['opensInNewTab'] = true;
	}

	return '<!-- wp:navigation-link ' . wp_json_encode( $attrs, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE ) . ' /-->';
};

/**
 * A list of links under a small heading.
 *
 * @param string                          $title Heading.
 * @param array<int, array<int, string>> $links Each: label, address.
 */
$column = static function ( $title, $links ) {
	$list = '';

	foreach ( $links as $link ) {
		$external = 0 === strpos( $link[1], 'https://modalkitwp.com' );
		$list    .= '<!-- wp:list-item --><li><a href="' . esc_url( $link[1] ) . '"' . ( $external ? ' target="_blank" rel="noreferrer noopener"' : '' ) . '>' . esc_html( $link[0] ) . '</a></li><!-- /wp:list-item -->';
	}

	return '<!-- wp:group --><div class="wp-block-group">'
		. '<!-- wp:heading --><h2 class="wp-block-heading">' . esc_html( $title ) . '</h2><!-- /wp:heading -->'
		. '<!-- wp:list --><ul class="wp-block-list">' . $list . '</ul><!-- /wp:list -->'
		. '</div><!-- /wp:group -->';
};

// The logo, linked to the welcome page.
$logo = '<!-- wp:image {"sizeSlug":"full","linkDestination":"custom","className":"mkd-logo"} --><figure class="wp-block-image size-full mkd-logo"><a href="' . esc_url( $index ? get_permalink( $index ) : home_url( '/' ) ) . '"><img src="' . esc_url( $art . ( $pro ? 'logo-pro.svg' : 'logo.svg' ) ) . '" alt="' . esc_attr( $pro ? 'Modal Kit Pro demo' : 'Modal Kit demo' ) . '"/></a></figure><!-- /wp:image -->';

$look = array();
if ( $index ) {
	$look[] = array( 'Welcome', get_permalink( $index ) );
	$look[] = array( 'Every demo', get_permalink( $index ) . '#demos' );
}
if ( $styles ) {
	$look[] = array( 'Styles', get_permalink( $styles ) );
}
if ( $together ) {
	$look[] = array( 'All at once', get_permalink( $together ) );
}
if ( $shop ) {
	$look[] = array( 'Shop', $shop );
}

$footer = '<!-- wp:group {"align":"full","className":"mkd mkd-footer"} --><div class="wp-block-group alignfull mkd mkd-footer">'
	. '<!-- wp:group {"className":"mkd-footer-top"} --><div class="wp-block-group mkd-footer-top">'
	. '<!-- wp:group {"className":"mkd-footer-about"} --><div class="wp-block-group mkd-footer-about">'
	. $logo
	. '<!-- wp:paragraph --><p>A demo site running in your browser, made with WordPress Playground. It’s yours to play with, and it’s gone when you close the page.</p><!-- /wp:paragraph -->'
	. '</div><!-- /wp:group -->'
	. $column( 'Look around', $look )
	. $column(
		'Make it yours',
		array(
			array( 'Edit the modals', $modals ),
			array( 'Add a modal', admin_url( 'post-new.php?post_type=mk_modal' ) ),
			array( 'Settings', $settings ),
		)
	)
	. $column(
		'Modal Kit',
		array(
			array( 'ModalKitWP.com', 'https://modalkitwp.com/' ),
			array( 'Docs', 'https://modalkitwp.com/docs/' ),
			$pro ? array( 'Pricing', 'https://modalkitwp.com/pricing/' ) : array( 'Modal Kit Pro', 'https://modalkitwp.com/pro/' ),
			array( 'Support', 'https://modalkitwp.com/support/' ),
		)
	)
	. '</div><!-- /wp:group -->'
	. '<!-- wp:image {"sizeSlug":"full","className":"mkd-boat"} --><figure class="wp-block-image size-full mkd-boat"><img src="' . esc_url( $art . 'boat.svg' ) . '" alt=""/></figure><!-- /wp:image -->'
	. '</div><!-- /wp:group -->';

// The header's menu: the theme's Navigation block shows the newest menu when
// it has none of its own, instead of a list of every page (WooCommerce's
// Cart, Checkout and My account included).
$menu = array();
if ( $index ) {
	// Where the welcome page isn't the home page, the menu leads to it.
	if ( (int) get_option( 'page_on_front' ) !== $index->ID ) {
		$menu[] = $item( 'Welcome', get_permalink( $index ) );
	}
	$menu[] = $item( 'Every demo', get_permalink( $index ) . '#demos' );
}
if ( $styles ) {
	$menu[] = $item( 'Styles', get_permalink( $styles ) );
}
if ( $together ) {
	$menu[] = $item( 'All at once', get_permalink( $together ) );
}
if ( $shop ) {
	$menu[] = $item( 'Shop', $shop );
}
if ( $cart ) {
	$menu[] = $item( 'Cart', $cart );
}
$menu[] = $item( 'Settings', $settings );

wp_insert_post(
	array(
		'post_type'    => 'wp_navigation',
		'post_status'  => 'publish',
		'post_title'   => 'Demo menu',
		'post_content' => implode( '', $menu ),
	)
);

// The theme's own header, with the logo in place of the site's name.
$header = get_block_template( get_stylesheet() . '//header', 'wp_template_part' );
$header = $header ? serialize_blocks( resolve_pattern_blocks( parse_blocks( $header->content ) ) ) : '';
$header = (string) preg_replace( '#<!-- wp:site-title .*?/-->#', $logo, $header, 1 );

// Saved copies of the theme's header and footer, as the Site Editor makes them.
foreach ( array_filter( compact( 'header', 'footer' ) ) as $area => $content ) {
	$existing = get_posts(
		array(
			'post_type'      => 'wp_template_part',
			'name'           => $area,
			'post_status'    => 'any',
			'posts_per_page' => 1,
			// phpcs:ignore WordPress.DB.SlowDBQuery.slow_db_query_tax_query -- One lookup in a demo.
			'tax_query'      => array(
				array(
					'taxonomy' => 'wp_theme',
					'field'    => 'name',
					'terms'    => get_stylesheet(),
				),
			),
		)
	);

	$part = wp_insert_post(
		wp_slash(
			array(
				'ID'           => $existing ? $existing[0]->ID : 0,
				'post_type'    => 'wp_template_part',
				'post_status'  => 'publish',
				'post_name'    => $area,
				'post_title'   => ucfirst( $area ),
				'post_content' => $content,
			)
		)
	);

	if ( $part && ! is_wp_error( $part ) ) {
		wp_set_object_terms( $part, get_stylesheet(), 'wp_theme' );
		wp_set_object_terms( $part, $area, 'wp_template_part_area' );
	}
}
