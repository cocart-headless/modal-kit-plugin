<?php
/**
 * Plugin Name: Modal Kit demos
 * Description: Lifts the automatic-open limit and the cool-down (Settings → General) on demo pages marked for it, styles the demo pages, gives the Playground demo a dashboard of its own, and gives demo forms a destination that sends nothing. Installed on the local dev site by `npm run demos`.
 * Author: CoCart Headless, LLC
 *
 * @package ModalKit
 */

defined( 'ABSPATH' ) || exit;

add_filter(
	'script_module_data_@wordpress/interactivity',
	static function ( $data ) {
		if ( isset( $data['state']['modal-kit'] ) && is_singular() && get_post_meta( get_queried_object_id(), '_modal_kit_demo_unlimited', true ) ) {
			$data['state']['modal-kit']['autoOpenLimit'] = 0;
			$data['state']['modal-kit']['cooldown']      = 0;
		}

		return $data;
	},
	20
);

// The demo pages' look, on the site and in the editor.
add_action(
	'enqueue_block_assets',
	static function () {
		$uploads = wp_upload_dir( null, false );
		$file    = $uploads['basedir'] . '/modal-kit-demo/demo.css';

		if ( file_exists( $file ) ) {
			wp_enqueue_style( 'modal-kit-demo', $uploads['baseurl'] . '/modal-kit-demo/demo.css', array(), (string) filemtime( $file ) );
		}
	}
);

// The free demo's download, on the page with its modal.
add_action(
	'wp_enqueue_scripts',
	static function () {
		$uploads = wp_upload_dir( null, false );
		$file    = $uploads['basedir'] . '/modal-kit-demo/download.js';

		if ( is_page( 'modal-kit-demos' ) && file_exists( $file ) ) {
			wp_enqueue_script_module( 'modal-kit-demo-download', $uploads['baseurl'] . '/modal-kit-demo/download.js', array(), (string) filemtime( $file ) );
		}
	}
);

/**
 * A demo's modal and page, by the demo's slug.
 *
 * @param string $slug Slug.
 * @return array{title: string, edit: string, view: string}|null
 */
function modal_kit_demo_links( $slug ) {
	$modal = get_page_by_path( 'demo-' . $slug, OBJECT, 'mk_modal' );
	$page  = get_page_by_path( 'modal-kit-demos/' . $slug );

	return $modal && $page ? array(
		'title' => $modal->post_title,
		'edit'  => admin_url( 'post.php?post=' . $modal->ID . '&action=edit' ),
		'view'  => get_permalink( $page ),
	) : null;
}

/**
 * The dashboard of the Playground demo: a welcome and four boxes for people
 * trying Modal Kit, in place of the ones WordPress and WooCommerce add. The
 * local dev site keeps the usual dashboard.
 */
function modal_kit_demo_dashboard() {
	global $wp_meta_boxes;

	if ( ! get_option( 'modal_kit_demo_site' ) ) {
		return;
	}

	// Keep Modal Kit's own box, when it adds one.
	foreach ( (array) ( $wp_meta_boxes['dashboard'] ?? array() ) as $context => $priorities ) {
		foreach ( (array) $priorities as $boxes ) {
			foreach ( array_keys( (array) $boxes ) as $id ) {
				if ( 0 !== strpos( (string) $id, 'modal_kit' ) ) {
					remove_meta_box( $id, 'dashboard', $context );
				}
			}
		}
	}

	remove_action( 'welcome_panel', 'wp_welcome_panel' );
	add_action( 'welcome_panel', 'modal_kit_demo_welcome' );

	$pro      = class_exists( '\ModalKit\Pro\Plugin' );
	$list     = 'edit.php?post_type=mk_modal';
	$discount = modal_kit_demo_links( 'discount-code' );
	$styles   = get_page_by_path( 'modal-kit-demos/styles' );

	$try = array(
		$discount ? array( 'Change a modal', 'Edit the Discount code demo, update it, then see it on its page.', $discount['edit'] ) : null,
		array( 'Make your own', 'Start blank or from a template and choose when it opens.', admin_url( 'post-new.php?post_type=mk_modal' ) ),
		$styles ? array( 'Compare the styles', 'The same offer in every style, side by side.', get_permalink( $styles ) ) : null,
		$pro ? array( 'Read form answers', 'Send the form in the Event RSVP demo, then find it under Submissions.', admin_url( $list . '&page=modal-kit-submissions' ) ) : null,
		$pro ? array( 'Test two versions', 'Set up an A/B test and let visitors pick the winner.', admin_url( $list . '&page=modal-kit-tests' ) ) : null,
		array( 'Set how often modals open', 'The limits this demo turns off are in Settings → General.', admin_url( $list . '&page=modal-kit-settings#general' ) ),
	);

	wp_add_dashboard_widget(
		'modal_kit_demo_try',
		'Things to try',
		static function () use ( $try ) {
			echo '<ul class="mkd-try">';
			foreach ( array_filter( $try ) as $item ) {
				printf( '<li><a href="%1$s">%2$s</a><span>%3$s</span></li>', esc_url( $item[2] ), esc_html( $item[0] ), esc_html( $item[1] ) );
			}
			echo '</ul>';
		},
		null,
		null,
		'normal'
	);

	$slugs = $pro
		? array( 'spin-to-win', 'event-rsvp', 'added-to-cart', 'feature-teaser', 'product-finder-quiz', 'discount-code' )
		: array( 'discount-code', 'shipping-notice', 'event-announcement', 'product-drop', 'parting-gift', 'video-tour' );

	wp_add_dashboard_widget(
		'modal_kit_demo_modals',
		'Demos to start with',
		static function () use ( $slugs, $list ) {
			echo '<ul class="mkd-modals">';
			foreach ( array_filter( array_map( 'modal_kit_demo_links', $slugs ) ) as $demo ) {
				printf(
					'<li><strong>%1$s</strong><span><a href="%2$s" aria-label="%4$s">See it</a><a href="%3$s" aria-label="%5$s">Edit</a></span></li>',
					esc_html( $demo['title'] ),
					esc_url( $demo['view'] ),
					esc_url( $demo['edit'] ),
					esc_attr( 'See it: ' . $demo['title'] ),
					esc_attr( 'Edit: ' . $demo['title'] )
				);
			}
			printf( '</ul><p class="mkd-all"><a href="%s">All modals</a></p>', esc_url( admin_url( $list ) ) );
		},
		null,
		null,
		'side'
	);

	wp_add_dashboard_widget(
		'modal_kit_demo_notes',
		'Good to know',
		static function () use ( $pro ) {
			echo '<ul class="mkd-notes"><li>This site runs in your browser. Nobody else sees your changes, and reloading the page starts it again.</li>'
				. '<li>Every modal opens every time here. On your own site, the defaults are one modal per page view, 20 seconds apart, and 7 days before a closed one opens by itself again.</li>'
				. ( $pro ? '<li>Demo forms work, but they don’t send your answers to any email service.</li><li>The shop takes test orders only, so no payment is made.</li>' : '' )
				. '</ul>';
		},
		null,
		null,
		'normal'
	);

	wp_add_dashboard_widget(
		'modal_kit_demo_help',
		'Help and next steps',
		static function () use ( $pro ) {
			$index = get_page_by_path( 'modal-kit-demos' );
			$links = array(
				'Read the docs'  => 'https://modalkitwp.com/docs/',
				'Ask a question' => 'https://modalkitwp.com/support/',
			) + ( $pro
				? array( 'See Pro pricing' => 'https://modalkitwp.com/pricing/' )
				: array(
					'Download Modal Kit' => $index ? get_permalink( $index ) . '#modal-get-modal-kit' : 'https://modalkitwp.com/',
					'See what Pro adds' => 'https://modalkitwp.com/pro/',
				) );
			echo '<ul class="mkd-help">';
			foreach ( $links as $label => $url ) {
				// Links within the demo stay in its tab.
				if ( 0 === strpos( $url, home_url() ) ) {
					printf( '<li><a href="%1$s">%2$s</a></li>', esc_url( $url ), esc_html( $label ) );
					continue;
				}
				printf( '<li><a href="%1$s" target="_blank" rel="noreferrer noopener">%2$s<span class="screen-reader-text"> (opens in a new tab)</span></a></li>', esc_url( $url ), esc_html( $label ) );
			}
			echo '</ul>';
		},
		null,
		null,
		'side'
	);
}
add_action( 'wp_dashboard_setup', 'modal_kit_demo_dashboard', 999 );

/**
 * The welcome at the top of the demo's dashboard.
 */
function modal_kit_demo_welcome() {
	$uploads = wp_upload_dir( null, false );
	$pro     = class_exists( '\ModalKit\Pro\Plugin' );
	$index   = get_page_by_path( 'modal-kit-demos' );
	?>
	<div class="mkd-welcome">
		<div class="mkd-welcome-text">
			<h2><?php echo esc_html( $pro ? 'Welcome to the Modal Kit Pro demo' : 'Welcome to the Modal Kit demo' ); ?></h2>
			<p>You’re behind the scenes of the demo site. Edit any modal, make your own, then see it on the site.</p>
			<p class="mkd-welcome-buttons">
				<a class="button button-primary button-hero" href="<?php echo esc_url( admin_url( 'post-new.php?post_type=mk_modal' ) ); ?>">Make a modal</a>
				<a class="button button-hero" href="<?php echo esc_url( admin_url( 'edit.php?post_type=mk_modal' ) ); ?>">Edit the demos</a>
				<?php if ( $index ) : ?>
					<a class="button button-hero" href="<?php echo esc_url( get_permalink( $index ) ); ?>">Back to the site</a>
				<?php endif; ?>
			</p>
		</div>
		<img src="<?php echo esc_url( $uploads['baseurl'] . '/modal-kit-demo/mascot-hello.svg' ); ?>" alt="">
	</div>
	<?php
}

add_action(
	'admin_enqueue_scripts',
	static function ( $hook ) {
		$uploads = wp_upload_dir( null, false );
		$file    = $uploads['basedir'] . '/modal-kit-demo/dashboard.css';

		if ( 'index.php' === $hook && get_option( 'modal_kit_demo_site' ) && file_exists( $file ) ) {
			wp_enqueue_style( 'modal-kit-demo-dashboard', $uploads['baseurl'] . '/modal-kit-demo/dashboard.css', array( 'dashboard' ), (string) filemtime( $file ) );
		}
	}
);

// Demo forms send to "Demo": the site takes the answers through the usual
// route (bot checks, the Submissions log, the after-submit message) and
// sends them nowhere.
add_filter(
	'modal_kit_pro_providers',
	static function ( $providers ) {
		if ( ! class_exists( '\ModalKit\Pro\Providers\Provider' ) ) {
			return $providers;
		}

		$providers[] = new class() extends \ModalKit\Pro\Providers\Provider {
			/**
			 * Provider id.
			 *
			 * @return string
			 */
			public function id() {
				return 'demo';
			}

			/**
			 * Name shown in wp-admin.
			 *
			 * @return string
			 */
			public function label() {
				return 'Demo (sends nothing)';
			}

			/**
			 * Surveys have no email field.
			 *
			 * @return bool
			 */
			public function needs_email() {
				return false;
			}

			/**
			 * Only the site takes the answers.
			 *
			 * @param array<string, mixed> $form Form block attributes.
			 * @return array<string, mixed>
			 */
			public function public_config( $form ) {
				unset( $form );

				return array( 'transport' => 'relay' );
			}

			/**
			 * Accepts the answers and keeps nothing.
			 *
			 * @param array<string, mixed>  $form   Form block attributes.
			 * @param array<string, string> $fields Fields.
			 * @param string[]              $tags   Tags.
			 * @return true
			 */
			public function send( $form, $fields, $tags ) {
				unset( $form, $fields, $tags );
				$this->sent = 'Demo: not sent anywhere';

				return true;
			}
		};

		return $providers;
	}
);
