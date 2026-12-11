<?php
/**
 * Check: modals that compete for the same page.
 *
 * @package ModalKit
 */

namespace ModalKit\Health\Checks;

use ModalKit\Admin\ModalList;
use ModalKit\Health\Check;
use ModalKit\Health\Overlaps;
use ModalKit\Meta;
use WP_Error;
use WP_Post;

defined( 'ABSPATH' ) || exit;

/**
 * Live modals that open by themselves on the same page, more than the
 * site's auto-open limit allows. When one of them doesn't cover the page
 * (a bar, corner or inline modal), the fix lets it show alongside the
 * others; Undo turns that off again.
 */
final class Overlap implements Check {

	/**
	 * Check id.
	 */
	const ID = 'overlap';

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
		return __( 'Overlapping modals', 'modal-kit' );
	}

	/**
	 * {@inheritDoc}
	 */
	public function interval() {
		return 'hourly';
	}

	/**
	 * {@inheritDoc}
	 */
	public function run() {
		$facts = array();

		foreach ( ModalList::ids_for_view( 'active' ) as $id ) {
			$post = get_post( $id );

			if ( $post instanceof WP_Post ) {
				$facts[ (int) $id ] = Overlaps::facts( $post );
			}
		}

		$problems = array();

		foreach ( Overlaps::conflicts( array_values( $facts ) ) as $conflict ) {
			$always = false;

			foreach ( $conflict['modals'] as $id ) {
				$always = $always || $facts[ $id ]['always'];
			}

			$problems[] = array(
				'key'      => implode( '-', $conflict['modals'] ),
				'modal'    => (int) $conflict['modals'][0],
				'severity' => 'warning',
				'data'     => array(
					'modals' => $conflict['modals'],
					'where'  => $conflict['where'],
					'limit'  => Overlaps::limit(),
					'always' => $always,
					'allow'  => Overlaps::can_allow( $facts, $conflict['modals'] ),
				),
			);
		}

		return $problems;
	}

	/**
	 * Titles of the modals in a problem.
	 *
	 * @param array<string, mixed> $problem Problem.
	 * @return string[]
	 */
	private static function titles( array $problem ) {
		return array_map(
			static function ( $id ) {
				return html_entity_decode( get_the_title( (int) $id ), ENT_QUOTES, 'UTF-8' );
			},
			(array) $problem['data']['modals']
		);
	}

	/**
	 * What Needs a look shows for a problem.
	 *
	 * @param array<string, mixed> $problem Problem, as run() found it.
	 * @return array<string, mixed>
	 */
	public function present( array $problem ) {
		$data   = $problem['data'];
		$titles = self::titles( $problem );
		$count  = count( $titles );
		$names  = wp_sprintf( '%l', $titles );

		$title = 2 === $count
			/* translators: %s: where, e.g. "on the homepage". */
			? sprintf( __( 'Two modals open by themselves %s', 'modal-kit' ), $data['where'] )
			/* translators: 1: number of modals, 2: where, e.g. "on the homepage". */
			: sprintf( __( '%1$d modals open by themselves %2$s', 'modal-kit' ), $count, $data['where'] );

		$limit = sprintf(
			/* translators: %d: number of modals. */
			_n( 'only %d modal opens by itself per page', 'only %d modals open by themselves per page', (int) $data['limit'], 'modal-kit' ),
			(int) $data['limit']
		);

		if ( 2 === $count ) {
			$text = $data['always']
				/* translators: 1: two modal names, 2: "only 1 modal opens by itself per page". */
				? __( '%1$s both wait to open there, but %2$s, so whichever opens first can keep the other from ever appearing.', 'modal-kit' )
				/* translators: 1: two modal names, 2: "only 1 modal opens by itself per page". */
				: __( '%1$s both wait to open there, but %2$s, so whichever opens first holds the other back until a later page.', 'modal-kit' );
		} else {
			$text = $data['always']
				/* translators: 1: modal names, 2: "only 2 modals open by themselves per page". */
				? __( '%1$s all wait to open there, but %2$s, so whichever open first can keep the others from ever appearing.', 'modal-kit' )
				/* translators: 1: modal names, 2: "only 2 modals open by themselves per page". */
				: __( '%1$s all wait to open there, but %2$s, so whichever open first hold the others back until a later page.', 'modal-kit' );
		}

		$text = sprintf( $text, $names, $limit );

		$actions = array();
		$allow   = (int) ( $data['allow'] ?? 0 );

		if ( $allow ) {
			$actions[] = array(
				'type'  => 'fix',
				/* translators: %s: modal title. */
				'label' => sprintf( __( 'Let %s show too', 'modal-kit' ), html_entity_decode( get_the_title( $allow ), ENT_QUOTES, 'UTF-8' ) ),
			);
		}

		$actions[] = array(
			'type'  => 'link',
			/* translators: %s: modal title. */
			'label' => sprintf( __( 'Edit where %s shows', 'modal-kit' ), $titles[ $count - 1 ] ?? '' ),
			'url'   => (string) get_edit_post_link( (int) end( $data['modals'] ), 'raw' ),
		);

		return array(
			'title'   => $title,
			'text'    => $text,
			'note'    => $allow ? __( 'Bars, corners and inline modals can be allowed alongside other modals, because they don’t cover the page.', 'modal-kit' ) : '',
			'actions' => $actions,
		);
	}

	/**
	 * Fixes a problem.
	 *
	 * @param array<string, mixed> $problem Problem, as run() found it.
	 * @return array<string, mixed>|WP_Error What undo() needs, or why it couldn't be fixed.
	 */
	public function fix( array $problem ) {
		$id = (int) ( $problem['data']['allow'] ?? 0 );

		if ( ! $id || ! get_post( $id ) ) {
			return new WP_Error( 'modal_kit_health_no_fix', __( 'None of these modals can show alongside the others.', 'modal-kit' ), array( 'status' => 400 ) );
		}

		if ( ! current_user_can( 'edit_post', $id ) ) {
			return new WP_Error( 'rest_forbidden', __( 'You can’t edit that modal.', 'modal-kit' ), array( 'status' => 403 ) );
		}

		$undo = array( 'was' => (bool) Meta::get( $id, 'allow_concurrent' ) );

		update_post_meta( $id, Meta::PREFIX . 'allow_concurrent', true );

		return $undo;
	}

	/**
	 * Undoes a fix.
	 *
	 * @param array<string, mixed> $problem Problem, as run() found it.
	 * @param array<string, mixed> $undo    What fix() returned.
	 * @return true|WP_Error
	 */
	public function undo( array $problem, array $undo ) {
		$id = (int) ( $problem['data']['allow'] ?? 0 );

		if ( ! $id || ! get_post( $id ) ) {
			return new WP_Error( 'modal_kit_health_gone', __( 'That modal no longer exists.', 'modal-kit' ), array( 'status' => 404 ) );
		}

		if ( empty( $undo['was'] ) ) {
			delete_post_meta( $id, Meta::PREFIX . 'allow_concurrent' );
		}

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
			__( '%s now shows alongside other modals.', 'modal-kit' ),
			html_entity_decode( get_the_title( (int) ( $problem['data']['allow'] ?? 0 ) ), ENT_QUOTES, 'UTF-8' )
		);
	}
}
