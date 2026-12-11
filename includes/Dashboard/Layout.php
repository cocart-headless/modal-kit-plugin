<?php
/**
 * Each person's Dashboard layout.
 *
 * @package ModalKit
 */

namespace ModalKit\Dashboard;

defined( 'ABSPATH' ) || exit;

/**
 * Which panels show, in which column and order, which summary tiles show,
 * and whether the checklist and Pro note are hidden. Saved per user in
 * the user meta `modal_kit_dashboard`; nothing is saved until someone
 * changes it, so everyone starts with the default.
 */
final class Layout {

	/**
	 * User meta key.
	 */
	const META = 'modal_kit_dashboard';

	/**
	 * Most summary tiles at once.
	 */
	const MAX_TILES = 5;

	/**
	 * The stored layout's schema, for the REST route.
	 *
	 * @return array<string, mixed>
	 */
	public static function schema() {
		$id = array(
			'type'    => 'string',
			'pattern' => '^[a-z0-9][a-z0-9-]{0,63}$',
		);

		return array(
			'type'                 => 'object',
			'additionalProperties' => false,
			'properties'           => array(
				'panels'        => array(
					'type'     => 'array',
					'maxItems' => 50,
					'items'    => array(
						'type'                 => 'object',
						'additionalProperties' => false,
						'required'             => array( 'id' ),
						'properties'           => array(
							'id'      => $id,
							'visible' => array( 'type' => 'boolean' ),
							'column'  => array(
								'type' => 'string',
								'enum' => array( 'main', 'side' ),
							),
						),
					),
				),
				'tiles'         => array(
					'type'     => 'array',
					'maxItems' => self::MAX_TILES,
					'items'    => $id,
				),
				'hideProTips'   => array( 'type' => 'boolean' ),
				'hideChecklist' => array( 'type' => 'boolean' ),
			),
		);
	}

	/**
	 * A user's saved layout ({} when they haven't changed anything).
	 *
	 * @param int $user_id User.
	 * @return array<string, mixed>
	 */
	public static function get( $user_id ) {
		$stored = get_user_meta( $user_id, self::META, true );

		return is_array( $stored ) ? self::sanitize( $stored ) : array();
	}

	/**
	 * Saves a user's layout; an empty one goes back to the default.
	 *
	 * @param int                  $user_id User.
	 * @param array<string, mixed> $layout  Layout.
	 * @return array<string, mixed> What was saved.
	 */
	public static function save( $user_id, $layout ) {
		$layout = self::sanitize( $layout );

		if ( ! $layout ) {
			delete_user_meta( $user_id, self::META );
		} else {
			update_user_meta( $user_id, self::META, $layout );
		}

		return $layout;
	}

	/**
	 * Keeps only what the schema allows (unknown ids stay: an add-on's
	 * panels keep their place while it's off).
	 *
	 * @param array<string, mixed> $layout Layout.
	 * @return array<string, mixed>
	 */
	public static function sanitize( $layout ) {
		$clean = array();
		$valid = static function ( $id ) {
			return is_string( $id ) && (bool) preg_match( '/^[a-z0-9][a-z0-9-]{0,63}$/', $id );
		};

		if ( isset( $layout['panels'] ) && is_array( $layout['panels'] ) ) {
			$clean['panels'] = array();
			$seen            = array();

			foreach ( array_slice( $layout['panels'], 0, 50 ) as $panel ) {
				if ( ! is_array( $panel ) || ! $valid( $panel['id'] ?? null ) || isset( $seen[ $panel['id'] ] ) ) {
					continue;
				}

				$seen[ $panel['id'] ] = true;
				$clean['panels'][]    = array(
					'id'      => $panel['id'],
					'visible' => ! isset( $panel['visible'] ) || (bool) $panel['visible'],
					'column'  => 'side' === ( $panel['column'] ?? '' ) ? 'side' : 'main',
				);
			}
		}

		if ( isset( $layout['tiles'] ) && is_array( $layout['tiles'] ) ) {
			$clean['tiles'] = array_slice( array_values( array_unique( array_filter( $layout['tiles'], $valid ) ) ), 0, self::MAX_TILES );
		}

		foreach ( array( 'hideProTips', 'hideChecklist' ) as $flag ) {
			if ( isset( $layout[ $flag ] ) ) {
				$clean[ $flag ] = (bool) $layout[ $flag ];
			}
		}

		return $clean;
	}
}
