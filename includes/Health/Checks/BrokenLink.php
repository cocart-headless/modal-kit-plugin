<?php
/**
 * Check: links in a modal that lead nowhere.
 *
 * @package ModalKit
 */

namespace ModalKit\Health\Checks;

use ModalKit\Admin\ModalList;
use ModalKit\Health\Check;
use ModalKit\Render;
use WP_Error;

defined( 'ABSPATH' ) || exit;

/**
 * Once a day, asks the site for every page a live modal links to (links to
 * this site only) and lists those that answer "Page not found" (404 or 410).
 * There's nothing to fix automatically: the problem links to the modal, and
 * can be ignored.
 */
final class BrokenLink implements Check {

	/**
	 * Check id.
	 */
	const ID = 'broken-link';

	/**
	 * Most links asked for in one run.
	 */
	const MAX_LINKS = 25;

	/**
	 * {@inheritDoc}
	 */
	public function id() {
		return self::ID;
	}

	/**
	 * {@inheritDoc}
	 */
	public function label() {
		return __( 'Broken links', 'modal-kit' );
	}

	/**
	 * {@inheritDoc}
	 */
	public function interval() {
		return 'daily';
	}

	/**
	 * Links to this site in a modal's content, as full URLs.
	 *
	 * @param string $content Post content.
	 * @return string[]
	 */
	public static function internal_links( $content ) {
		if ( ! preg_match_all( '/\shref\s*=\s*(["\'])(.*?)\1/i', (string) $content, $matches ) ) {
			return array();
		}

		$home   = wp_parse_url( home_url( '/' ) );
		$host   = strtolower( (string) ( $home['host'] ?? '' ) );
		$prefix = Render::link_prefix();
		$links  = array();

		foreach ( $matches[2] as $href ) {
			$href = trim( html_entity_decode( (string) $href, ENT_QUOTES, 'UTF-8' ) );

			// Same-page anchors, other schemes and links that open a modal.
			if ( '' === $href || '#' === $href[0] || preg_match( '/^(?:mailto|tel|sms|javascript|data):/i', $href ) ) {
				continue;
			}

			if ( false !== strpos( $href, '#' . $prefix ) || preg_match( '/[?&]modal=/', $href ) ) {
				continue;
			}

			if ( '/' === $href[0] && ( ! isset( $href[1] ) || '/' !== $href[1] ) ) {
				$href = home_url( $href );
			}

			$parts = wp_parse_url( $href );

			if ( ! is_array( $parts ) || empty( $parts['host'] ) || strtolower( $parts['host'] ) !== $host ) {
				continue;
			}

			if ( ! in_array( strtolower( (string) ( $parts['scheme'] ?? 'https' ) ), array( 'http', 'https' ), true ) ) {
				continue;
			}

			// The page, without its anchor.
			$url = strtok( $href, '#' );

			if ( is_string( $url ) && ! preg_match( '#/wp-(?:admin|login\.php)#', $url ) ) {
				$links[ $url ] = true;
			}
		}

		return array_keys( $links );
	}

	/**
	 * Whether a page answers "Page not found".
	 *
	 * @param string $url URL.
	 * @return bool|null Null when the site couldn't be asked.
	 */
	public static function missing( $url ) {
		$args = array(
			'timeout'     => 5,
			'redirection' => 3,
			/** This filter is documented in wp-includes/class-wp-http-streams.php */
			'sslverify'   => apply_filters( 'https_local_ssl_verify', false ), // phpcs:ignore WordPress.NamingConventions.PrefixAllGlobals.NonPrefixedHooknameFound -- Core filter.
		);

		$response = wp_safe_remote_head( $url, $args );

		// Some servers don't answer HEAD: ask for the page instead.
		if ( ! is_wp_error( $response ) && 405 === (int) wp_remote_retrieve_response_code( $response ) ) {
			$response = wp_safe_remote_get( $url, array_merge( $args, array( 'limit_response_size' => 1024 ) ) );
		}

		if ( is_wp_error( $response ) ) {
			return null;
		}

		return in_array( (int) wp_remote_retrieve_response_code( $response ), array( 404, 410 ), true );
	}

	/**
	 * {@inheritDoc}
	 */
	public function run() {
		$problems = array();
		$asked    = array();

		foreach ( ModalList::ids_for_view( 'active' ) as $id ) {
			$post = get_post( $id );

			if ( ! $post ) {
				continue;
			}

			foreach ( self::internal_links( $post->post_content ) as $url ) {
				if ( ! array_key_exists( $url, $asked ) ) {
					if ( count( $asked ) >= self::MAX_LINKS ) {
						break 2;
					}

					$asked[ $url ] = self::missing( $url );
				}

				if ( true === $asked[ $url ] ) {
					$problems[] = array(
						'key'      => $id . '-' . substr( md5( $url ), 0, 10 ),
						'modal'    => (int) $id,
						'severity' => 'warning',
						'data'     => array( 'url' => $url ),
					);
				}
			}
		}

		return $problems;
	}

	/**
	 * What Needs a look shows for a problem.
	 *
	 * @param array<string, mixed> $problem Problem, as run() found it.
	 * @return array<string, mixed>
	 */
	public function present( array $problem ) {
		$url  = (string) $problem['data']['url'];
		$path = (string) wp_parse_url( $url, PHP_URL_PATH );
		$path = '' === $path ? '/' : $path;

		return array(
			/* translators: %s: modal title. */
			'title'   => sprintf( __( 'Broken link in %s', 'modal-kit' ), html_entity_decode( get_the_title( (int) $problem['modal'] ), ENT_QUOTES, 'UTF-8' ) ),
			/* translators: %s: site path, e.g. /visit-2024/. */
			'text'    => sprintf( __( 'A link to %s now returns “Page not found”.', 'modal-kit' ), $path ),
			'actions' => array(
				array(
					'type'  => 'link',
					'label' => __( 'Edit the link', 'modal-kit' ),
					'url'   => (string) get_edit_post_link( (int) $problem['modal'], 'raw' ),
				),
				array(
					'type'  => 'ignore',
					'label' => __( 'Ignore', 'modal-kit' ),
				),
			),
		);
	}

	/**
	 * Fixes a problem.
	 *
	 * @param array<string, mixed> $problem Problem, as run() found it.
	 * @return WP_Error A broken link is fixed in the modal itself.
	 */
	public function fix( array $problem ) {
		return new WP_Error( 'modal_kit_health_no_fix', __( 'A broken link is fixed in the modal itself.', 'modal-kit' ), array( 'status' => 400 ) );
	}

	/**
	 * Undoes a fix.
	 *
	 * @param array<string, mixed> $problem Problem, as run() found it.
	 * @param array<string, mixed> $undo    What fix() returned.
	 * @return WP_Error There's no fix to undo.
	 */
	public function undo( array $problem, array $undo ) {
		return new WP_Error( 'modal_kit_health_no_fix', __( 'A broken link is fixed in the modal itself.', 'modal-kit' ), array( 'status' => 400 ) );
	}

	/**
	 * The words for a fixed problem, e.g. "Welcome offer now opens 5 seconds after the page loads."
	 *
	 * @param array<string, mixed> $problem Problem, as run() found it.
	 * @return string
	 */
	public function fixed_text( array $problem ) {
		return '';
	}
}
