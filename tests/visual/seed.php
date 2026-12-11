<?php
/**
 * Seeds the visual fixture site from data/fixture.json. Run with WP-CLI on a
 * freshly installed site, with the set-up's plugins active:
 *
 * Command: `wp eval-file tests/visual/seed.php`.
 *
 * Works with Modal Kit 1.0.2 and later, with or without Pro, so every set-up
 * gets the same site.
 *
 * @package ModalKit
 */

// phpcs:disable WordPress.DB.DirectDatabaseQuery, WordPress.WP.AlternativeFunctions

defined( 'ABSPATH' ) || exit;

// eval-file runs this inside a function.
global $wpdb;

$modal_kit_visual = json_decode( (string) file_get_contents( __DIR__ . '/data/fixture.json' ), true );

if ( ! is_array( $modal_kit_visual ) ) {
	WP_CLI::error( 'Could not read data/fixture.json.' );
}

/**
 * Block markup helpers.
 */
final class Modal_Kit_Visual_Markup {

	/**
	 * A heading.
	 *
	 * @param string $text Text.
	 * @return string
	 */
	public static function heading( $text ) {
		return "<!-- wp:heading -->\n<h2 class=\"wp-block-heading\">" . esc_html( $text ) . "</h2>\n<!-- /wp:heading -->";
	}

	/**
	 * A paragraph.
	 *
	 * @param string $text Text.
	 * @return string
	 */
	public static function paragraph( $text ) {
		return "<!-- wp:paragraph -->\n<p>" . $text . "</p>\n<!-- /wp:paragraph -->";
	}

	/**
	 * Buttons: the first solid, the rest outlined.
	 *
	 * @param string[] $labels Labels.
	 * @param bool     $copy   Whether the first button copies its label.
	 * @return string
	 */
	public static function buttons( $labels, $copy = false ) {
		if ( ! $labels ) {
			return '';
		}

		$inner = array();

		foreach ( array_values( $labels ) as $index => $label ) {
			$attrs = array();
			$class = 'wp-block-button';

			if ( $index > 0 ) {
				$attrs['className'] = 'is-style-outline';
				$class             .= ' is-style-outline';
			}

			if ( $copy && 0 === $index ) {
				$attrs['modalKitAction']   = 'copy';
				$attrs['modalKitCopyText'] = $label;
			}

			$inner[] = '<!-- wp:button' . ( $attrs ? ' ' . wp_json_encode( $attrs ) : '' ) . " -->\n<div class=\"" . $class . '"><a class="wp-block-button__link wp-element-button">' . esc_html( $label ) . "</a></div>\n<!-- /wp:button -->";
		}

		return "<!-- wp:buttons -->\n<div class=\"wp-block-buttons\">" . implode( "\n\n", $inner ) . "</div>\n<!-- /wp:buttons -->";
	}

	/**
	 * A cover block, the media side of a split modal.
	 *
	 * @return string
	 */
	public static function media() {
		return '<!-- wp:cover {"dimRatio":100,"overlayColor":"accent-3","isUserOverlayColor":true,"minHeight":240,"layout":{"type":"constrained"}} -->
<div class="wp-block-cover" style="min-height:240px"><span aria-hidden="true" class="wp-block-cover__background has-accent-3-background-color has-background-dim-100 has-background-dim"></span><div class="wp-block-cover__inner-container"><!-- wp:paragraph -->
<p></p>
<!-- /wp:paragraph --></div></div>
<!-- /wp:cover -->';
	}

	/**
	 * A YouTube embed.
	 *
	 * @return string
	 */
	public static function video() {
		return '<!-- wp:embed {"url":"https://www.youtube.com/watch?v=aqz-KE-bpKQ","type":"video","providerNameSlug":"youtube","responsive":true,"className":"wp-embed-aspect-16-9 wp-has-aspect-ratio"} -->
<figure class="wp-block-embed is-type-video is-provider-youtube wp-block-embed-youtube wp-embed-aspect-16-9 wp-has-aspect-ratio"><div class="wp-block-embed__wrapper">
https://www.youtube.com/watch?v=aqz-KE-bpKQ
</div></figure>
<!-- /wp:embed -->';
	}

	/**
	 * The whole modal.
	 *
	 * @param array<string, mixed> $modal Modal from the fixture.
	 * @return string
	 */
	public static function modal( $modal ) {
		$kind  = $modal['kind'] ?? '';
		$attrs = array(
			'lock'        => array(
				'move'   => true,
				'remove' => true,
			),
			'modalLayout' => $modal['layout'],
		);

		if ( ! empty( $modal['position'] ) ) {
			$attrs['position'] = $modal['position'];
		}

		if ( ! empty( $modal['style'] ) ) {
			$attrs['className'] = 'is-style-' . $modal['style'];
		}

		$parts = array( self::heading( $modal['heading'] ) );

		if ( '' !== (string) $modal['text'] ) {
			$parts[] = self::paragraph( esc_html( $modal['text'] ) );
		}

		if ( 'video' === $kind ) {
			$parts = array( self::video() );
		}

		$buttons = self::buttons( (array) $modal['buttons'], 'coupon' === $kind );

		if ( '' !== $buttons ) {
			$parts[] = $buttons;
		}

		$inner = implode( "\n\n", $parts );

		if ( 'split' === $kind ) {
			$inner = self::media() . "\n\n<!-- wp:group {\"layout\":{\"type\":\"constrained\"}} -->\n<div class=\"wp-block-group\">" . $inner . "</div>\n<!-- /wp:group -->";
		}

		return '<!-- wp:modal-kit/modal ' . wp_json_encode( $attrs ) . " -->\n" . $inner . "\n<!-- /wp:modal-kit/modal -->";
	}
}

// Site.
update_option( 'blogname', 'Modal Kit Fixture' );
update_option( 'blogdescription', 'The same site on every run' );
update_option( 'timezone_string', 'UTC' );
update_option( 'gmt_offset', 0 );
update_option( 'start_of_week', 1 );
update_option( 'date_format', 'F j, Y' );
update_option( 'time_format', 'g:i a' );
update_option( 'permalink_structure', '/%postname%/' );
update_option( 'show_on_front', 'posts' );
flush_rewrite_rules();

// Default content made by the installer, at fixed dates.
$wpdb->query( $wpdb->prepare( "UPDATE {$wpdb->posts} SET post_date = %s, post_date_gmt = %s, post_modified = %s, post_modified_gmt = %s", $modal_kit_visual['published'], $modal_kit_visual['published'], $modal_kit_visual['published'], $modal_kit_visual['published'] ) );
$wpdb->query( $wpdb->prepare( "UPDATE {$wpdb->comments} SET comment_date = %s, comment_date_gmt = %s", $modal_kit_visual['published'], $modal_kit_visual['published'] ) );

// One user per role.
foreach ( $modal_kit_visual['users'] as $modal_kit_visual_user ) {
	if ( ! get_role( $modal_kit_visual_user['role'] ) || username_exists( $modal_kit_visual_user['login'] ) ) {
		continue;
	}

	wp_insert_user(
		array(
			'user_login'      => $modal_kit_visual_user['login'],
			'user_pass'       => 'password',
			'user_email'      => $modal_kit_visual_user['login'] . '@example.test',
			'role'            => $modal_kit_visual_user['role'],
			'user_registered' => $modal_kit_visual['published'],
		)
	);
}

// The admin's screens: no welcome panels or pointers, the block editor's
// welcome guide already seen.
$modal_kit_visual_admin = get_user_by( 'login', 'admin' );

if ( $modal_kit_visual_admin ) {
	update_user_meta( $modal_kit_visual_admin->ID, 'show_welcome_panel', 0 );
	update_user_meta( $modal_kit_visual_admin->ID, 'dismissed_wp_pointers', 'wp496_privacy,theme_editor_notice,plugin_editor_notice' );
	update_user_meta(
		$modal_kit_visual_admin->ID,
		$wpdb->get_blog_prefix() . 'persisted_preferences',
		array(
			'core/edit-post' => array(
				'welcomeGuide'         => false,
				'welcomeGuideTemplate' => false,
			),
			'core'           => array(
				'isComplementaryAreaVisible' => true,
			),
			'_modified'      => '2026-11-20T09:00:00.000Z',
		)
	);
}

// The style library.
if ( class_exists( '\ModalKit\UserStyles' ) && class_exists( '\ModalKit\StyleSchema' ) ) {
	foreach ( $modal_kit_visual['styles'] as $modal_kit_visual_style ) {
		$modal_kit_visual_raw          = json_decode( (string) file_get_contents( dirname( __DIR__, 2 ) . '/src/styles/' . $modal_kit_visual_style['from'] . '.json' ), true );
		$modal_kit_visual_raw['slug']  = $modal_kit_visual_style['slug'];
		$modal_kit_visual_raw['label'] = $modal_kit_visual_style['name'];
		$modal_kit_visual_read         = \ModalKit\StyleSchema::read( $modal_kit_visual_raw );

		if ( $modal_kit_visual_read['style'] ) {
			\ModalKit\UserStyles::save( $modal_kit_visual_read['style'], 'yours', $modal_kit_visual_style['from'] );
		}
	}
}

// The store's coupon.
if ( class_exists( 'WC_Coupon' ) && ! wc_get_coupon_id_by_code( $modal_kit_visual['coupon']['code'] ) ) {
	$modal_kit_visual_coupon = new WC_Coupon();
	$modal_kit_visual_coupon->set_code( $modal_kit_visual['coupon']['code'] );
	$modal_kit_visual_coupon->set_discount_type( 'percent' );
	$modal_kit_visual_coupon->set_amount( $modal_kit_visual['coupon']['amount'] );
	$modal_kit_visual_coupon->set_date_created( $modal_kit_visual['published'] );
	$modal_kit_visual_coupon->save();
}

// Modals, each with a page that only it targets.
$modal_kit_visual_ids = array();

foreach ( $modal_kit_visual['modals'] as $modal_kit_visual_modal ) {
	$modal_kit_visual_page = wp_insert_post(
		array(
			'post_type'    => 'page',
			'post_status'  => 'publish',
			'post_title'   => $modal_kit_visual_modal['title'],
			'post_name'    => 'visual-' . $modal_kit_visual_modal['slug'],
			'post_date'    => $modal_kit_visual['published'],
			'post_content' => Modal_Kit_Visual_Markup::paragraph( 'A page for the ' . esc_html( $modal_kit_visual_modal['title'] ) . ' modal.' )
				. "\n\n<!-- wp:heading {\"anchor\":\"pricing\"} -->\n<h2 class=\"wp-block-heading\" id=\"pricing\">Pricing</h2>\n<!-- /wp:heading -->\n\n"
				. Modal_Kit_Visual_Markup::paragraph( 'Plans start at $10 a month.' ),
		)
	);

	$modal_kit_visual_status = $modal_kit_visual_modal['status'] ?? 'publish';
	$modal_kit_visual_date   = $modal_kit_visual_modal['date'] ?? $modal_kit_visual['published'];
	$modal_kit_visual_id     = wp_insert_post(
		array(
			'post_type'     => 'mk_modal',
			'post_status'   => $modal_kit_visual_status,
			'post_title'    => $modal_kit_visual_modal['title'],
			'post_name'     => $modal_kit_visual_modal['slug'],
			'post_date'     => $modal_kit_visual_date,
			'post_date_gmt' => $modal_kit_visual_date,
			'post_author'   => $modal_kit_visual_admin ? $modal_kit_visual_admin->ID : 1,
			'post_content'  => wp_slash( Modal_Kit_Visual_Markup::modal( $modal_kit_visual_modal ) ),
		),
		true
	);

	if ( is_wp_error( $modal_kit_visual_id ) ) {
		WP_CLI::error( $modal_kit_visual_id->get_error_message() );
	}

	$modal_kit_visual_ids[ $modal_kit_visual_modal['slug'] ] = $modal_kit_visual_id;

	$modal_kit_visual_rules = array(
		'showOn' => array(
			'mode'      => 'include',
			'include'   => array( '/visual-' . $modal_kit_visual_modal['slug'] . '/' ),
			'exclude'   => array(),
			'postTypes' => array(),
		),
	);

	if ( ! empty( $modal_kit_visual_modal['schedule'] ) ) {
		$modal_kit_visual_rules['schedule'] = array(
			'start' => $modal_kit_visual_modal['schedule'][0],
			'end'   => $modal_kit_visual_modal['schedule'][1],
		);
	}

	update_post_meta( $modal_kit_visual_id, '_modal_kit_enabled', $modal_kit_visual_modal['enabled'] ?? true );
	update_post_meta( $modal_kit_visual_id, '_modal_kit_triggers', $modal_kit_visual_modal['triggers'] );
	update_post_meta( $modal_kit_visual_id, '_modal_kit_rules', array_merge( \ModalKit\Meta::schema( 'rules' )['default'], $modal_kit_visual_rules ) );

	// Every modal was last edited when it was published.
	$wpdb->update(
		$wpdb->posts,
		array(
			'post_modified'     => $modal_kit_visual_date,
			'post_modified_gmt' => $modal_kit_visual_date,
		),
		array( 'ID' => $modal_kit_visual_id )
	);
	clean_post_cache( $modal_kit_visual_id );
}

// Modal Kit Pro: a month of results, and the submissions log.
if ( class_exists( '\ModalKit\Pro\Results' ) ) {
	\ModalKit\Pro\Results::install();

	$modal_kit_visual_week = array( 1.0, 1.1, 0.9, 1.2, 0.8, 0.7, 1.05 );

	foreach ( $modal_kit_visual['modals'] as $modal_kit_visual_modal ) {
		if ( empty( $modal_kit_visual_modal['counts'] ) ) {
			continue;
		}

		list( $modal_kit_visual_shown, $modal_kit_visual_converted, $modal_kit_visual_quick ) = $modal_kit_visual_modal['counts'];

		for ( $modal_kit_visual_ago = 30; $modal_kit_visual_ago >= 1; $modal_kit_visual_ago-- ) {
			$modal_kit_visual_factor = $modal_kit_visual_week[ $modal_kit_visual_ago % 7 ];
			$modal_kit_visual_day    = gmdate( 'Y-m-d', strtotime( '-' . $modal_kit_visual_ago . ' days', strtotime( current_time( 'Y-m-d' ) ) ) );
			$modal_kit_visual_s      = (int) round( $modal_kit_visual_shown * $modal_kit_visual_factor );
			$modal_kit_visual_c      = (int) round( $modal_kit_visual_converted * $modal_kit_visual_factor );
			$modal_kit_visual_q      = min( (int) round( $modal_kit_visual_quick * $modal_kit_visual_factor ), $modal_kit_visual_s - $modal_kit_visual_c );
			$modal_kit_visual_id     = $modal_kit_visual_ids[ $modal_kit_visual_modal['slug'] ];

			\ModalKit\Pro\Results::record( $modal_kit_visual_id, 'shown', '', $modal_kit_visual_s, $modal_kit_visual_day );
			\ModalKit\Pro\Results::record( $modal_kit_visual_id, 'visitors', '', (int) round( $modal_kit_visual_s * 0.8 ), $modal_kit_visual_day );
			\ModalKit\Pro\Results::record( $modal_kit_visual_id, 'converted', 'clicked', $modal_kit_visual_c, $modal_kit_visual_day );
			\ModalKit\Pro\Results::record( $modal_kit_visual_id, 'closed', '', $modal_kit_visual_s, $modal_kit_visual_day );
			\ModalKit\Pro\Results::record( $modal_kit_visual_id, 'dismissed', '2', $modal_kit_visual_q, $modal_kit_visual_day );
			\ModalKit\Pro\Results::record( $modal_kit_visual_id, 'dismissed', '15', max( 0, $modal_kit_visual_s - $modal_kit_visual_c - $modal_kit_visual_q ), $modal_kit_visual_day );
		}
	}
}

// Modal Kit's own usage counts (from 1.1.0): two months, so the Dashboard
// can compare a month with the one before. Phones see about a third.
if ( class_exists( '\ModalKit\Usage' ) ) {
	\ModalKit\Usage::create_table();

	$modal_kit_visual_week = array( 1.0, 1.1, 0.9, 1.2, 0.8, 0.7, 1.05 );

	for ( $modal_kit_visual_ago = 60; $modal_kit_visual_ago >= 1; $modal_kit_visual_ago-- ) {
		$modal_kit_visual_factor = $modal_kit_visual_week[ $modal_kit_visual_ago % 7 ] * ( $modal_kit_visual_ago > 30 ? 0.9 : 1.0 );
		$modal_kit_visual_day    = gmdate( 'Y-m-d', strtotime( '-' . $modal_kit_visual_ago . ' days', strtotime( current_time( 'Y-m-d' ) ) ) );
		$modal_kit_visual_rows   = array();

		foreach ( $modal_kit_visual['modals'] as $modal_kit_visual_modal ) {
			if ( empty( $modal_kit_visual_modal['counts'] ) ) {
				continue;
			}

			list( $modal_kit_visual_shown, $modal_kit_visual_converted, $modal_kit_visual_quick ) = $modal_kit_visual_modal['counts'];

			$modal_kit_visual_id = $modal_kit_visual_ids[ $modal_kit_visual_modal['slug'] ];
			$modal_kit_visual_s  = (int) round( $modal_kit_visual_shown * $modal_kit_visual_factor );
			$modal_kit_visual_c  = (int) round( $modal_kit_visual_converted * $modal_kit_visual_factor );
			$modal_kit_visual_q  = min( (int) round( $modal_kit_visual_quick * $modal_kit_visual_factor ), $modal_kit_visual_s - $modal_kit_visual_c );
			$modal_kit_visual_m  = (int) round( $modal_kit_visual_s / 3 );

			$modal_kit_visual_rows[ $modal_kit_visual_id . ':desktop' ] = array(
				'armed'        => $modal_kit_visual_s * 2 - $modal_kit_visual_m,
				'shown'        => $modal_kit_visual_s - $modal_kit_visual_m,
				'clicks'       => $modal_kit_visual_c - (int) round( $modal_kit_visual_c / 3 ),
				'quick_closes' => $modal_kit_visual_q - (int) round( $modal_kit_visual_q / 3 ),
			);
			$modal_kit_visual_rows[ $modal_kit_visual_id . ':mobile' ]  = array(
				'armed'        => $modal_kit_visual_m,
				'shown'        => $modal_kit_visual_m,
				'clicks'       => (int) round( $modal_kit_visual_c / 3 ),
				'quick_closes' => (int) round( $modal_kit_visual_q / 3 ),
			);
		}

		\ModalKit\Usage::record( $modal_kit_visual_rows, $modal_kit_visual_day );
	}
}

if ( class_exists( '\ModalKit\Pro\Submissions' ) ) {
	\ModalKit\Pro\Submissions::maybe_install();

	foreach ( $modal_kit_visual['submissions'] as $modal_kit_visual_submission ) {
		$wpdb->insert(
			\ModalKit\Pro\Submissions::table(),
			array(
				'created_at' => $modal_kit_visual_submission['date'],
				'modal_id'   => $modal_kit_visual_ids[ $modal_kit_visual_submission['modal'] ],
				'service'    => $modal_kit_visual_submission['service'],
				'status'     => $modal_kit_visual_submission['status'],
				'detail'     => 'failed' === $modal_kit_visual_submission['status'] ? 'The webhook answered 500.' : '',
				'attempts'   => 'failed' === $modal_kit_visual_submission['status'] ? 3 : 1,
			)
		);
	}
}

WP_CLI::success( sprintf( 'Seeded %d modals.', count( $modal_kit_visual_ids ) ) );
