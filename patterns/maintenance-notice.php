<?php
/**
 * Starter pattern: Maintenance notice (centered).
 *
 * @package ModalKit
 */

use ModalKit\Patterns;

defined( 'ABSPATH' ) || exit;

return array(
	'slug'        => 'modal-kit/maintenance-notice',
	'title'       => _x( 'Maintenance notice', 'Pattern title', 'modal-kit' ),
	'description' => __( 'Tell visitors about planned work, or that you have moved. Set its dates in Display rules.', 'modal-kit' ),
	'categories'  => array( 'modal-kit-announcement' ),
	'keywords'    => array( __( 'maintenance', 'modal-kit' ), __( 'moved', 'modal-kit' ), __( 'closed', 'modal-kit' ), __( 'notice', 'modal-kit' ) ),
	'content'     => Patterns::modal(
		array(
			'modalLayout' => 'centered',
			'size'        => 's',
		),
		array(
			Patterns::paragraph(
				__( 'Planned work', 'modal-kit' ),
				array(
					'eyebrow'  => true,
					'fontSize' => Patterns::font_size( 'small' ),
				)
			),
			Patterns::heading( __( 'Back on Monday at 9 am', 'modal-kit' ) ),
			Patterns::paragraph( __( 'We are updating the site this weekend. You can still look around, but orders and messages will wait until Monday.', 'modal-kit' ) ),
			Patterns::buttons(
				array(
					array(
						'text' => __( 'Contact us', 'modal-kit' ),
						'url'  => '#',
					),
				)
			),
		)
	),
	'settings'    => array(
		'triggers' => array(
			array(
				'type'  => 'load',
				'delay' => 0,
			),
		),
	),
);
