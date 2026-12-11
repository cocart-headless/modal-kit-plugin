<?php
/**
 * The Dashboard's panels and summary tiles.
 *
 * @package ModalKit
 */

namespace ModalKit\Dashboard;

defined( 'ABSPATH' ) || exit;

/**
 * Which panels and tiles exist, their default place and order, and how a
 * person's saved layout arranges them. The app has the same lists (an
 * add-on adds to both); this side lets the page print every panel heading
 * before the app starts.
 */
final class Panels {

	/**
	 * The panels, in their default order. Summary tiles always sit on top;
	 * the rest go in the main or side column.
	 *
	 * @return array<int, array{id: string, title: string, column: string}>
	 */
	public static function all() {
		$panels = array(
			array(
				'id'     => 'summary',
				'title'  => __( 'Summary tiles', 'modal-kit' ),
				'column' => 'top',
			),
			array(
				'id'     => 'needs-look',
				'title'  => __( 'Needs a look', 'modal-kit' ),
				'column' => 'side',
			),
			array(
				'id'     => 'modals',
				'title'  => __( 'Your modals', 'modal-kit' ),
				'column' => 'main',
			),
			array(
				'id'     => 'coming-up',
				'title'  => __( 'Coming up', 'modal-kit' ),
				'column' => 'main',
			),
			array(
				'id'     => 'devices',
				'title'  => __( 'Where they’re seen', 'modal-kit' ),
				'column' => 'main',
			),
			array(
				'id'     => 'setup',
				'title'  => __( 'Your setup', 'modal-kit' ),
				'column' => 'side',
			),
			array(
				'id'     => 'pro-note',
				'title'  => __( 'Pro note', 'modal-kit' ),
				'column' => 'side',
			),
		);

		/**
		 * Filters the Dashboard's panels, for an add-on that adds its own
		 * (it registers the same ids in the app).
		 *
		 * @param array<int, array{id: string, title: string, column: string}> $panels Panels.
		 */
		return (array) apply_filters( 'modal_kit_dashboard_panels', $panels );
	}

	/**
	 * The summary tiles shown by default.
	 *
	 * @return string[]
	 */
	public static function default_tiles() {
		/**
		 * Filters the summary tiles a person sees until they choose their own
		 * (at most five), for an add-on whose tiles matter more.
		 *
		 * @param string[] $tiles Tile ids.
		 */
		$tiles = (array) apply_filters( 'modal_kit_dashboard_tiles', array( 'live', 'shown', 'clicks', 'quick-closes' ) );

		return array_slice( array_values( array_filter( array_map( 'strval', $tiles ) ) ), 0, Layout::MAX_TILES );
	}

	/**
	 * The panels in a person's order and columns: saved ones first, in
	 * their saved order, then any they haven't placed yet in the default
	 * order. Hidden panels are left out.
	 *
	 * @param array<string, mixed> $layout Saved layout.
	 * @return array{top: array<int, array<string, string>>, main: array<int, array<string, string>>, side: array<int, array<string, string>>}
	 */
	public static function arrange( $layout ) {
		$known   = array();
		$columns = array(
			'top'  => array(),
			'main' => array(),
			'side' => array(),
		);

		foreach ( self::all() as $panel ) {
			if ( isset( $panel['id'], $panel['title'] ) ) {
				$known[ (string) $panel['id'] ] = $panel;
			}
		}

		$placed = array();

		foreach ( (array) ( $layout['panels'] ?? array() ) as $saved ) {
			$id = (string) ( $saved['id'] ?? '' );

			if ( ! isset( $known[ $id ] ) || isset( $placed[ $id ] ) ) {
				continue;
			}

			$placed[ $id ] = true;

			if ( empty( $saved['visible'] ) ) {
				continue;
			}

			$panel  = $known[ $id ];
			$column = 'top' === ( $panel['column'] ?? '' ) ? 'top' : ( 'side' === ( $saved['column'] ?? '' ) ? 'side' : 'main' );

			$columns[ $column ][] = $panel;
		}

		foreach ( $known as $id => $panel ) {
			if ( isset( $placed[ $id ] ) ) {
				continue;
			}

			$column               = in_array( $panel['column'] ?? '', array( 'top', 'side' ), true ) ? $panel['column'] : 'main';
			$columns[ $column ][] = $panel;
		}

		return $columns;
	}
}
