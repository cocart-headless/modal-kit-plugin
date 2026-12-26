<?php
/**
 * Plugin Name: Modal Kit e2e helpers
 * Description: Test-site only. Answers YouTube and Vimeo oEmbed lookups locally, so the e2e suite needs no network.
 *
 * @package ModalKit
 */

defined( 'ABSPATH' ) || exit;

// tests/e2e/rtl.spec.js: a right-to-left site without a language pack.
add_action(
	'init',
	static function () {
		if ( isset( $_COOKIE['modal_kit_e2e_rtl'] ) ) {
			$GLOBALS['wp_locale']->text_direction = 'rtl';
		}
	},
	0
);

/*
 * In wp-env the site's own address (localhost:8889) only works outside the
 * containers. Requests the site sends itself, as Simply Static's export does,
 * connect to the web server's container instead, at the same address.
 */
if ( defined( 'MODAL_KIT_E2E_LOOPBACK' ) ) {
	add_action(
		'http_api_curl',
		static function ( $handle ) {
			$home = wp_parse_url( home_url() );
			curl_setopt( $handle, CURLOPT_CONNECT_TO, array( $home['host'] . ':' . ( $home['port'] ?? 80 ) . ':' . MODAL_KIT_E2E_LOOPBACK ) ); // phpcs:ignore WordPress.WP.AlternativeFunctions.curl_curl_setopt -- WordPress has no option for it.
		}
	);
}

add_filter(
	'pre_oembed_result',
	static function ( $result, $url ) {
		if ( preg_match( '#(?:youtu\.be/|youtube\.com/watch\?v=)([\w-]+)#', $url, $match ) ) {
			return '<iframe title="Test video" width="640" height="360" src="https://www.youtube.com/embed/' . esc_attr( $match[1] ) . '?feature=oembed" frameborder="0" allowfullscreen></iframe>';
		}

		if ( preg_match( '#vimeo\.com/(\d+)#', $url, $match ) ) {
			return '<iframe title="Test video" width="640" height="360" src="https://player.vimeo.com/video/' . esc_attr( $match[1] ) . '" frameborder="0" allowfullscreen></iframe>';
		}

		return $result;
	},
	10,
	2
);

/*
 * Modal Kit Pro: fake email services and webhooks, so form tests need no
 * network. Kit accepts the key "kit-e2e-key", Mailchimp "mc-e2e-key-us21".
 * Webhook addresses on hooks.example containing "fail" answer 500.
 */
add_filter(
	'pre_http_request',
	static function ( $pre, $args, $url ) {
		$host = (string) wp_parse_url( $url, PHP_URL_HOST );
		$path = (string) wp_parse_url( $url, PHP_URL_PATH );
		$json = static function ( $code, $body ) {
			return array(
				'headers'  => array( 'content-type' => 'application/json' ),
				'body'     => wp_json_encode( $body ),
				'response' => array(
					'code'    => $code,
					'message' => 200 === $code ? 'OK' : 'Error',
				),
				'cookies'  => array(),
			);
		};

		if ( 'api.kit.com' === $host ) {
			if ( 'kit-e2e-key' !== ( $args['headers']['X-Kit-Api-Key'] ?? '' ) ) {
				return $json( 401, array( 'errors' => array( 'The API key is invalid' ) ) );
			}

			if ( false !== strpos( $path, '/forms' ) ) {
				return $json(
					200,
					array(
						'forms' => array(
							array(
								'id'   => 1234,
								'name' => 'Welcome offer signup',
							),
						),
					)
				);
			}

			if ( false !== strpos( $path, '/tags' ) ) {
				return $json(
					200,
					array(
						'tags' => array(
							array(
								'id'   => 55,
								'name' => 'welcome-15',
							),
						),
					)
				);
			}

			return $json( 200, array( 'account' => array( 'name' => 'Fieldnote' ) ) );
		}

		if ( preg_match( '/\.api\.mailchimp\.com$/', $host ) ) {
			if ( 'Basic ' . base64_encode( 'modal-kit:mc-e2e-key-us21' ) !== ( $args['headers']['Authorization'] ?? '' ) ) { // phpcs:ignore WordPress.PHP.DiscouragedPHPFunctions.obfuscation_base64_encode
				return $json( 401, array( 'detail' => 'Your API key may be invalid.' ) );
			}

			if ( false !== strpos( $path, '/lists' ) ) {
				return $json(
					200,
					array(
						'lists' => array(
							array(
								'id'   => 'list9',
								'name' => 'Field Notes',
							),
						),
					)
				);
			}

			return $json( 200, array( 'account_id' => 'acc1' ) );
		}

		if ( 'app.kit.com' === $host ) {
			return $json( 200, array( 'status' => 'success' ) );
		}

		// GetResponse: key "gr-e2e-key"; one list, one tag; contacts queued.
		if ( 'api.getresponse.com' === $host ) {
			if ( 'api-key gr-e2e-key' !== ( $args['headers']['X-Auth-Token'] ?? '' ) ) {
				return $json(
					401,
					array(
						'code'    => 1014,
						'message' => 'Unable to authenticate',
					)
				);
			}

			if ( false !== strpos( $path, '/campaigns' ) ) {
				return $json(
					200,
					array(
						array(
							'campaignId' => 'gr1',
							'name'       => 'field_notes',
						),
					)
				);
			}

			if ( false !== strpos( $path, '/tags' ) ) {
				return $json(
					200,
					array(
						array(
							'tagId' => 'grt1',
							'name'  => 'popup',
						),
					)
				);
			}

			return false !== strpos( $path, '/contacts' ) ? $json( 202, array() ) : $json( 200, array( 'accountId' => 'gra' ) );
		}

		// Emma: account 1001 with keys "pub" / "priv".
		if ( 'api.e2ma.net' === $host ) {
			if ( 'Basic ' . base64_encode( 'pub:priv' ) !== ( $args['headers']['Authorization'] ?? '' ) || 0 !== strpos( $path, '/1001/' ) ) { // phpcs:ignore WordPress.PHP.DiscouragedPHPFunctions.obfuscation_base64_encode
				return $json( 401, array( 'error' => 'Unauthorized' ) );
			}

			return false !== strpos( $path, '/members/signup' )
				? $json(
					200,
					array(
						'member_id' => 9,
						'status'    => 'o',
					)
				)
				: $json(
					200,
					array(
						array(
							'member_group_id' => 77,
							'group_name'      => 'Readers',
						),
					)
				);
		}

		// HubSpot: token "hs-e2e-token", account 4455, one form.
		if ( 'api.hubapi.com' === $host ) {
			if ( 'Bearer hs-e2e-token' !== ( $args['headers']['Authorization'] ?? '' ) ) {
				return $json( 401, array( 'message' => 'Authentication credentials not found.' ) );
			}

			return false !== strpos( $path, '/forms' )
				? $json(
					200,
					array(
						'results' => array(
							array(
								'id'   => 'f00d-cafe',
								'name' => 'Newsletter',
							),
						),
					)
				)
				: $json( 200, array( 'portalId' => 4455 ) );
		}

		if ( 'hooks.example' === $host ) {
			return false !== strpos( $url, 'fail' ) ? $json( 500, array() ) : $json( 200, array( 'ok' => true ) );
		}

		if ( 'challenges.cloudflare.com' === $host ) {
			return $json( 200, array( 'success' => 'e2e-token' === ( $args['body']['response'] ?? '' ) ) );
		}

		return $pre;
	},
	10,
	3
);

// WooCommerce: the store is open (no "Coming soon" page) and never
// redirects to its onboarding wizard.
add_filter(
	'pre_option_woocommerce_coming_soon',
	static function () {
		return 'no';
	}
);
add_filter( 'woocommerce_enable_setup_wizard', '__return_false' );
add_filter( 'woocommerce_prevent_automatic_wizard_redirect', '__return_true' );

/*
 * The package server: a fake license API for Modal Kit Pro (key
 * "MODALKIT-0E2E0000-0000-4000-8000-000000000001" works, "MODALKIT-0E2E0000-0000-4000-8000-000000000002" has no sites left) and a fake update
 * endpoint, for Modal Kit and Pro, offering 9.9.9, with 0.0.9 to roll back to.
 */

// The test site is "local", where Pro only validates keys. Treat it as live,
// so the license spec covers activation and the site limit.
add_filter( 'modal_kit_pro_is_staging', '__return_false' );

// Never install a rollback here: the plugins are linked to the repos.
add_filter( 'modal_kit_pre_rollback', '__return_true' );
add_filter( 'modal_kit_pro_pre_rollback', '__return_true' );
add_filter(
	'pre_http_request',
	static function ( $pre, $args, $url ) {
		$host = (string) wp_parse_url( $url, PHP_URL_HOST );
		$json = static function ( $code, $body ) {
			return array(
				'headers'  => array(),
				'body'     => wp_json_encode( $body ),
				'response' => array(
					'code'    => $code,
					'message' => '',
				),
				'cookies'  => array(),
			);
		};

		if ( 'packages.cocartheadless.com' === $host && false !== strpos( $url, '/license-keys/' ) ) {
			$body    = json_decode( (string) $args['body'], true );
			$license = array(
				'status'            => 'granted',
				'display_key'       => 'MODALKIT-****-0001',
				'limit_activations' => 1,
				'expires_at'        => '2027-10-10T00:00:00Z',
			);

			if ( str_ends_with( $url, '/deactivate' ) ) {
				return $json( 204, array() );
			}

			if ( 'MODALKIT-0E2E0000-0000-4000-8000-000000000002' === ( $body['key'] ?? '' ) ) {
				return $json( 403, array( 'error' => 'NotPermitted' ) );
			}

			if ( 'MODALKIT-0E2E0000-0000-4000-8000-000000000001' !== ( $body['key'] ?? '' ) ) {
				return $json( 404, array( 'error' => 'ResourceNotFound' ) );
			}

			return str_ends_with( $url, '/activate' )
				? $json(
					200,
					array(
						'id'          => 'e2e-activation',
						'license_key' => $license,
					)
				)
				: $json( 200, $license );
		}

		if ( 'packages.cocartheadless.com' === $host ) {
			return $json(
				200,
				array(
					'version'       => '9.9.9',
					'download_link' => 'https://packages.cocartheadless.com/e2e.zip',
					'versions'      => array(
						'0.0.9' => 'https://packages.cocartheadless.com/e2e-0.0.9.zip',
						'9.9.9' => 'https://packages.cocartheadless.com/e2e.zip',
					),
				)
			);
		}

		return $pre;
	},
	10,
	3
);

/*
 * Modal Kit Pro bot checks: the providers' `siteverify`, answered
 * locally. The published test secrets pass (Turnstile's "2x" secret fails),
 * as their real services would. reCAPTCHA v3 has no test key: the e2e suite
 * serves a fake Google script whose tokens read "e2e-v3:{action}:{score}".
 */
add_filter(
	'pre_http_request',
	static function ( $pre, $args, $url ) {
		if ( ! preg_match( '#^https://(challenges\.cloudflare\.com/turnstile/v0|api\.hcaptcha\.com|www\.google\.com/recaptcha/api)/siteverify$#', $url ) ) {
			return $pre;
		}

		$body   = (array) $args['body'];
		$token  = (string) ( $body['response'] ?? '' );
		$secret = (string) ( $body['secret'] ?? '' );
		$answer = array( 'success' => false );

		if ( preg_match( '/^e2e-v3:(\w+):([\d.]+)$/', $token, $match ) && 'v3-e2e-secret' === $secret ) {
			$answer = array(
				'success'  => true,
				'hostname' => (string) wp_parse_url( home_url(), PHP_URL_HOST ),
				'action'   => $match[1],
				'score'    => (float) $match[2],
			);
		} elseif ( '' !== $token && in_array( $secret, array( '1x0000000000000000000000000000000AA', '0x0000000000000000000000000000000000000000', '6LeIxAcTAAAAAGG-vFI1TnRWxMZNFuojJ4WifJWe' ), true ) ) { // phpcs:ignore PHPCompatibility.Miscellaneous.ValidIntegers.HexNumericStringFound -- A key, not a number.
			$answer = array(
				'success'  => true,
				'hostname' => 'test.example',
			);
		}

		return array(
			'headers'  => array(),
			'body'     => wp_json_encode( $answer ),
			'response' => array(
				'code'    => 200,
				'message' => 'OK',
			),
			'cookies'  => array(),
		);
	},
	10,
	3
);

/*
 * Modal Kit Pro A/B tests: seeds daily totals per variant, so the e2e suite
 * can show every result state without sending thousands of events.
 */
add_action(
	'rest_api_init',
	static function () {
		register_rest_route(
			'modal-kit-e2e/v1',
			'/ab-seed',
			array(
				'methods'             => 'POST',
				'permission_callback' => static function () {
					return current_user_can( 'manage_options' );
				},
				'callback'            => static function ( WP_REST_Request $request ) {
					if ( ! class_exists( '\ModalKit\Pro\Results' ) ) {
						return new WP_Error( 'no_pro', 'Modal Kit Pro is off.', array( 'status' => 400 ) );
					}

					$modal = (int) $request['modal'];
					$round = (int) ( $request['round'] ?? 1 );
					$goal  = (string) ( $request['goal'] ?? 'signed_up' );

					foreach ( (array) $request['totals'] as $letter => $totals ) {
						\ModalKit\Pro\Results::record( $modal, 'shown', '', (int) $totals['shown'], '', (string) $letter, $round );
						\ModalKit\Pro\Results::record( $modal, 'converted', $goal, (int) $totals['converted'], '', (string) $letter, $round );
					}

					return array( 'seeded' => true );
				},
			)
		);
	}
);

// The Pro suites send far more than one visitor would, and rerun within the hour.
foreach ( array( 'modal_kit_pro_events_rate_limit', 'modal_kit_pro_play_rate_limit', 'modal_kit_pro_address_daily_limit' ) as $modal_kit_e2e_limit ) {
	add_filter(
		$modal_kit_e2e_limit,
		static function () {
			return 1000000;
		}
	);
}

/*
 * Removes some of the current user's own meta (Modal Kit's, and the
 * WordPress Dashboard's hidden boxes), so a spec starts from a person who
 * hasn't dismissed or chosen anything.
 */
add_action(
	'rest_api_init',
	static function () {
		register_rest_route(
			'modal-kit-e2e/v1',
			'/my-meta/(?P<key>modal_kit_[a-z0-9_]+|metaboxhidden_dashboard)',
			array(
				'methods'             => 'DELETE',
				'permission_callback' => static function () {
					return is_user_logged_in();
				},
				'callback'            => static function ( WP_REST_Request $request ) {
					return array( 'deleted' => delete_user_meta( get_current_user_id(), (string) $request['key'] ) );
				},
			)
		);
	}
);

/*
 * The stored form of a Modal Kit option, so a spec can check that a screen
 * saved it byte for byte the same: GET reads it serialized, POST stores a
 * JSON value, DELETE removes it.
 */
add_action(
	'rest_api_init',
	static function () {
		register_rest_route(
			'modal-kit-e2e/v1',
			'/option/(?P<name>modal_kit_[a-z0-9_]+)',
			array(
				'methods'             => array( 'GET', 'POST', 'DELETE' ),
				'permission_callback' => static function () {
					return current_user_can( 'manage_options' );
				},
				'callback'            => static function ( WP_REST_Request $request ) {
					$name = (string) $request['name'];

					if ( 'POST' === $request->get_method() ) {
						// Straight to the database, as an earlier version would have left it.
						delete_option( $name );
						add_option( $name, json_decode( (string) $request['value'], true ) );
					} elseif ( 'DELETE' === $request->get_method() ) {
						delete_option( $name );
					}

					wp_cache_delete( 'alloptions', 'options' );
					wp_cache_delete( $name, 'options' );

					global $wpdb;
					$raw = $wpdb->get_var( $wpdb->prepare( "SELECT option_value FROM {$wpdb->options} WHERE option_name = %s", $name ) ); // phpcs:ignore WordPress.DB.DirectDatabaseQuery

					return array( 'raw' => $raw );
				},
			)
		);
	}
);

/*
 * Usage counts: GET reads a modal's rows (today, by device), POST adds
 * today's views and clicks for one modal on desktop (so a spec can reach a
 * suggestion's threshold without sending hundreds of events), DELETE
 * empties the table. The suites send more than one visitor would.
 */
add_action(
	'rest_api_init',
	static function () {
		register_rest_route(
			'modal-kit-e2e/v1',
			'/usage',
			array(
				'methods'             => array( 'GET', 'POST', 'DELETE' ),
				'permission_callback' => static function () {
					return current_user_can( 'manage_options' );
				},
				'callback'            => static function ( WP_REST_Request $request ) {
					global $wpdb;

					if ( ! class_exists( '\ModalKit\Usage' ) ) {
						return new WP_Error( 'no_usage', 'Usage counts need Modal Kit 1.1.', array( 'status' => 400 ) );
					}

					$table = \ModalKit\Usage::table();

					if ( 'DELETE' === $request->get_method() ) {
						$wpdb->query( $wpdb->prepare( 'DELETE FROM %i', $table ) ); // phpcs:ignore WordPress.DB.DirectDatabaseQuery
						return array( 'deleted' => true );
					}

					if ( 'POST' === $request->get_method() ) {
						return array(
							'seeded' => \ModalKit\Usage::record(
								array(
									(int) $request['modal'] . ':desktop' => array(
										'armed'  => (int) $request['shown'],
										'shown'  => (int) $request['shown'],
										'clicks' => (int) $request['clicks'],
									),
								)
							),
						);
					}

					$rows = $wpdb->get_results( $wpdb->prepare( 'SELECT device, armed, shown, clicks, quick_closes FROM %i WHERE modal_id = %d', $table, (int) $request['modal'] ), ARRAY_A ); // phpcs:ignore WordPress.DB.DirectDatabaseQuery
					$out  = array();

					foreach ( $rows as $row ) {
						$out[ $row['device'] ] = array_map( 'intval', array_diff_key( $row, array( 'device' => true ) ) );
					}

					return (object) $out;
				},
			)
		);
	}
);

add_filter(
	'modal_kit_usage_rate_limit',
	static function () {
		return 1000000;
	}
);

// Modal Kit's guides count as seen unless a test says otherwise, so they
// don't cover the screens every other test uses. tests/e2e/guides.spec.js
// sets them to false to see them, and resets the preferences after.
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

// Milestone notices stay off unless a spec turns them on with the option
// modal_kit_e2e_milestones, so the first modal a spec publishes doesn't put
// one above every Dashboard after it.
add_filter(
	'modal_kit_milestone',
	static function ( $notice ) {
		return get_option( 'modal_kit_e2e_milestones' ) ? $notice : null;
	},
	PHP_INT_MAX
);
