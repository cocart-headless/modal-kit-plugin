<?php
/**
 * Check: the theme's button styles win over a modal's style.
 *
 * @package ModalKit
 */

namespace ModalKit\Health\Checks;

use ModalKit\Admin\ModalList;
use ModalKit\Health\Check;
use ModalKit\Layouts;
use ModalKit\Render;
use WP_Error;

defined( 'ABSPATH' ) || exit;

/**
 * Best effort: when someone who can see the Dashboard has a modal with one
 * of the fixed styles open on the site, the browser compares its buttons
 * with the style and reports back (POST /modal-kit/v1/health/report). So it
 * only knows about modals seen that way. The fix gives that modal's button
 * styles the last word (`!important`); Undo takes it away.
 */
final class ThemeClash implements Check {

	/**
	 * Check id.
	 */
	const ID = 'theme-clash';

	/**
	 * Post meta: what the browser last found ({ at, found }).
	 */
	const REPORT_META = '_modal_kit_theme_clash';

	/**
	 * Post meta: the modal's button styles win over the theme's.
	 */
	const STRONG_META = '_modal_kit_strong_buttons';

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
		return __( 'Theme restyles buttons', 'modal-kit' );
	}

	/**
	 * {@inheritDoc}
	 */
	public function interval() {
		return 'hourly';
	}

	/**
	 * Whether a modal uses one of the fixed styles (the theme-native style
	 * takes the theme's buttons on purpose).
	 *
	 * @param int $id Modal ID.
	 * @return bool
	 */
	public static function has_fixed_style( $id ) {
		$post  = get_post( $id );
		$block = $post ? Render::find_modal_block( parse_blocks( $post->post_content ) ) : null;

		if ( ! $block ) {
			return false;
		}

		return '' !== (string) ( Layouts::resolve( $block['attrs'] )['style']['slug'] ?? '' );
	}

	/**
	 * Saves what the browser found for a modal.
	 *
	 * @param int  $id    Modal ID.
	 * @param bool $found Whether the theme restyles its buttons.
	 * @return void
	 */
	public static function report( $id, $found ) {
		update_post_meta(
			$id,
			self::REPORT_META,
			array(
				'at'    => time(),
				'found' => (bool) $found,
			)
		);
	}

	/**
	 * {@inheritDoc}
	 */
	public function run() {
		$problems = array();

		foreach ( ModalList::ids_for_view( 'active' ) as $id ) {
			$report = get_post_meta( $id, self::REPORT_META, true );

			if ( ! is_array( $report ) || empty( $report['found'] ) || get_post_meta( $id, self::STRONG_META, true ) || ! self::has_fixed_style( $id ) ) {
				continue;
			}

			$problems[] = array(
				'key'      => (string) $id,
				'modal'    => (int) $id,
				'severity' => 'warning',
				'data'     => array( 'at' => (int) ( $report['at'] ?? 0 ) ),
			);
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
		$id    = (int) $problem['modal'];
		$title = html_entity_decode( get_the_title( $id ), ENT_QUOTES, 'UTF-8' );

		return array(
			/* translators: %s: modal title. */
			'title'   => sprintf( __( 'Your theme restyles the buttons in %s', 'modal-kit' ), $title ),
			'text'    => sprintf(
				/* translators: %s: theme name. */
				__( '%s’s button styles are overriding the modal’s, so its buttons don’t look like the style you picked.', 'modal-kit' ),
				wp_get_theme()->get( 'Name' )
			),
			'note'    => __( 'Checked when you preview a modal.', 'modal-kit' ),
			'actions' => array(
				array(
					'type'  => 'fix',
					'label' => __( 'Keep the modal’s style', 'modal-kit' ),
				),
				array(
					'type'  => 'link',
					'label' => __( 'Show me', 'modal-kit' ),
					'url'   => self::preview_url( $id ),
				),
			),
		);
	}

	/**
	 * A page the modal shows on, opened as a preview.
	 *
	 * @param int $id Modal ID.
	 * @return string
	 */
	public static function preview_url( $id ) {
		$rules = \ModalKit\Meta::get( $id, 'rules' );
		$url   = home_url( '/' );

		if ( 'include' === $rules['showOn']['mode'] ) {
			foreach ( (array) $rules['showOn']['include'] as $entry ) {
				$entry = trim( (string) $entry );

				if ( preg_match( '/^post:(\d+)$/', $entry, $match ) && get_permalink( (int) $match[1] ) ) {
					$url = (string) get_permalink( (int) $match[1] );
					break;
				}

				if ( '' !== $entry && '/' === $entry[0] ) {
					$url = home_url( rtrim( $entry, '*' ) );
					break;
				}
			}
		}

		return add_query_arg( 'modal', 'preview', $url );
	}

	/**
	 * Fixes a problem.
	 *
	 * @param array<string, mixed> $problem Problem, as run() found it.
	 * @return array<string, mixed>|WP_Error What undo() needs, or why it couldn't be fixed.
	 */
	public function fix( array $problem ) {
		$id = (int) $problem['modal'];

		if ( ! get_post( $id ) ) {
			return new WP_Error( 'modal_kit_health_gone', __( 'That modal no longer exists.', 'modal-kit' ), array( 'status' => 404 ) );
		}

		update_post_meta( $id, self::STRONG_META, true );

		return array();
	}

	/**
	 * Undoes a fix.
	 *
	 * @param array<string, mixed> $problem Problem, as run() found it.
	 * @param array<string, mixed> $undo    What fix() returned.
	 * @return true|WP_Error
	 */
	public function undo( array $problem, array $undo ) {
		delete_post_meta( (int) $problem['modal'], self::STRONG_META );

		return true;
	}

	/**
	 * The words for a fixed problem, e.g. "Welcome offer now opens 5 seconds after the page loads."
	 *
	 * @param array<string, mixed> $problem Problem, as run() found it.
	 * @return string
	 */
	public function fixed_text( array $problem ) {
		return sprintf(
			/* translators: %s: modal title. */
			__( 'The buttons in %s now keep the modal’s style.', 'modal-kit' ),
			html_entity_decode( get_the_title( (int) $problem['modal'] ), ENT_QUOTES, 'UTF-8' )
		);
	}
}
