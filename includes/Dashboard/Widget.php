<?php
/**
 * The Modal Kit widget on the WordPress Dashboard.
 *
 * @package ModalKit
 */

namespace ModalKit\Dashboard;

use ModalKit\Admin\SettingsPage;
use ModalKit\Health\Runner;
use ModalKit\Pause;
use ModalKit\PostType;
use ModalKit\Settings;
use ModalKit\Usage;

defined( 'ABSPATH' ) || exit;

/**
 * Offered unless Settings → Dashboard says not to, and off until each person
 * turns it on in the WordPress Dashboard's Screen Options. Only for people
 * who can see the Modal Kit Dashboard. Drawn on the server: no script.
 */
final class Widget {

	/**
	 * Widget id.
	 */
	const ID = 'modal_kit';

	/**
	 * User meta: 'on' or 'off', once the person has chosen in Screen Options.
	 */
	const CHOICE = 'modal_kit_widget';

	/**
	 * Registers hooks.
	 *
	 * @return void
	 */
	public function register_hooks() {
		add_action( 'wp_dashboard_setup', array( __CLASS__, 'register' ) );
		add_filter( 'default_hidden_meta_boxes', array( __CLASS__, 'default_hidden' ), 10, 2 );
		add_filter( 'hidden_meta_boxes', array( __CLASS__, 'hidden' ), 10, 2 );
		add_action( 'added_user_meta', array( __CLASS__, 'remember' ), 10, 4 );
		add_action( 'updated_user_meta', array( __CLASS__, 'remember' ), 10, 4 );
	}

	/**
	 * Whether the widget is offered to the current user.
	 *
	 * @return bool
	 */
	public static function offered() {
		return 'off' !== Settings::value( 'dashboard_settings', 'widget' ) && Page::can_view();
	}

	/**
	 * Adds the widget.
	 *
	 * @return void
	 */
	public static function register() {
		if ( self::offered() ) {
			wp_add_dashboard_widget( self::ID, 'Modal Kit', array( __CLASS__, 'render' ) );
		}
	}

	/**
	 * Off for people who never changed the Dashboard's Screen Options.
	 *
	 * @param string[]   $hidden Hidden boxes.
	 * @param \WP_Screen $screen Screen.
	 * @return string[]
	 */
	public static function default_hidden( $hidden, $screen ) {
		if ( $screen instanceof \WP_Screen && 'dashboard' === $screen->id ) {
			$hidden[] = self::ID;
		}

		return $hidden;
	}

	/**
	 * Off for people who changed Screen Options before the widget existed,
	 * until they turn it on.
	 *
	 * @param string[]   $hidden Hidden boxes.
	 * @param \WP_Screen $screen Screen.
	 * @return string[]
	 */
	public static function hidden( $hidden, $screen ) {
		if ( ! $screen instanceof \WP_Screen || 'dashboard' !== $screen->id ) {
			return $hidden;
		}

		if ( '' === (string) get_user_meta( get_current_user_id(), self::CHOICE, true ) && ! in_array( self::ID, (array) $hidden, true ) ) {
			$hidden[] = self::ID;
		}

		return $hidden;
	}

	/**
	 * Notes the person's choice when Screen Options saves the Dashboard's
	 * hidden boxes (they're all sent each time).
	 *
	 * @param int    $meta_id  Meta ID.
	 * @param int    $user_id  User ID.
	 * @param string $meta_key Meta key.
	 * @param mixed  $value    Hidden boxes.
	 * @return void
	 */
	public static function remember( $meta_id, $user_id, $meta_key, $value ) {
		unset( $meta_id );

		if ( 'metaboxhidden_dashboard' !== $meta_key ) {
			return;
		}

		update_user_meta( (int) $user_id, self::CHOICE, in_array( self::ID, (array) $value, true ) ? 'off' : 'on' );
	}

	/**
	 * What the widget shows.
	 *
	 * @return array<string, mixed>
	 */
	public static function data() {
		$week   = Data::range( '7d' );
		$totals = Data::totals( $week );
		$counts = Data::modal_counts();
		$top    = null;

		foreach ( Data::per_modal( $week )['totals'] as $id => $numbers ) {
			if ( ! $numbers['shown'] || ( $top && $top['shown'] >= $numbers['shown'] ) ) {
				continue;
			}

			$post = get_post( (int) $id );

			if ( ! $post || PostType::NAME !== $post->post_type || ! current_user_can( 'edit_post', $post->ID ) ) {
				continue;
			}

			$top = array(
				'title'  => html_entity_decode( get_the_title( $post ), ENT_QUOTES, 'UTF-8' ),
				'url'    => (string) get_edit_post_link( $post->ID, 'raw' ),
				'shown'  => (int) $numbers['shown'],
				'clicks' => (int) $numbers['clicks'],
			);
		}

		$errors = array();

		foreach ( Runner::for_dashboard()['problems'] as $problem ) {
			if ( 'error' === $problem['severity'] ) {
				$errors[] = $problem['title'];
			}
		}

		$type = get_post_type_object( PostType::NAME );

		$data = array(
			'live'     => (int) $counts['live'],
			'paused'   => Pause::is_paused(),
			'shown'    => (int) $totals['shown'],
			'clicks'   => (int) $totals['clicks'],
			'top'      => $top,
			'errors'   => $errors,
			'counting' => Usage::counting(),
			'urls'     => array(
				'dashboard' => Page::url(),
				'problems'  => Page::url() . '#modal-kit-panel-needs-look',
				'add'       => $type && current_user_can( $type->cap->create_posts ) ? admin_url( 'post-new.php?post_type=' . PostType::NAME ) : '',
				'settings'  => SettingsPage::can_manage() ? SettingsPage::url( 'dashboard' ) : '',
			),
		);

		/**
		 * Filters what the WordPress Dashboard widget shows.
		 *
		 * @param array<string, mixed> $data Widget data.
		 */
		return (array) apply_filters( 'modal_kit_dashboard_widget', $data );
	}

	/**
	 * A percentage with one decimal, or a dash.
	 *
	 * @param int $part  Part.
	 * @param int $whole Whole.
	 * @return string
	 */
	private static function rate( $part, $whole ) {
		return $whole ? number_format_i18n( 100 * $part / $whole, 1 ) . '%' : '—';
	}

	/**
	 * Draws the widget.
	 *
	 * @return void
	 */
	public static function render() {
		$data  = self::data();
		$stats = array(
			array(
				'value' => $data['paused'] ? '0' : number_format_i18n( $data['live'] ),
				'label' => $data['paused'] ? __( 'live · paused', 'modal-kit' ) : __( 'live', 'modal-kit' ),
			),
			array(
				'value' => number_format_i18n( $data['shown'] ),
				'label' => __( 'shown this week', 'modal-kit' ),
			),
			array(
				'value' => self::rate( $data['clicks'], $data['shown'] ),
				'label' => __( 'click rate', 'modal-kit' ),
			),
		);

		/**
		 * Filters the widget's three numbers, so an add-on can show its own.
		 *
		 * @param array<int, array{value: string, label: string}> $stats Numbers.
		 * @param array<string, mixed>                            $data  Widget data.
		 */
		$stats = (array) apply_filters( 'modal_kit_dashboard_widget_stats', $stats, $data );

		echo '<div class="modal-kit-widget">';
		echo '<ul class="modal-kit-widget__stats">';

		foreach ( $stats as $stat ) {
			echo '<li><strong>' . esc_html( (string) $stat['value'] ) . '</strong><span>' . esc_html( (string) $stat['label'] ) . '</span></li>';
		}

		echo '</ul>';

		if ( ! $data['counting'] ) {
			echo '<p class="modal-kit-widget__line">' . esc_html__( 'Counting is off, so these numbers don’t grow.', 'modal-kit' );

			if ( $data['urls']['settings'] ) {
				echo ' <a href="' . esc_url( $data['urls']['settings'] ) . '">' . esc_html__( 'Turn it on', 'modal-kit' ) . '</a>';
			}

			echo '</p>';
		} else {
			$line = $data['top'] ? array(
				'label' => __( 'Top this week:', 'modal-kit' ),
				'title' => $data['top']['title'],
				'url'   => $data['top']['url'],
				'text'  => '',
				'rate'  => self::rate( $data['top']['clicks'], $data['top']['shown'] ),
			) : null;

			/**
			 * Filters the line under the numbers, so an add-on can show its
			 * own: a label, a linked title, text after it and a figure.
			 *
			 * @param array{label: string, title: string, url: string, text: string, rate: string}|null $line Line, or null for none.
			 * @param array<string, mixed>                                                               $data Widget data.
			 */
			$line = apply_filters( 'modal_kit_dashboard_widget_line', $line, $data );

			if ( is_array( $line ) && ! empty( $line['title'] ) ) {
				printf(
					'<p class="modal-kit-widget__line">%1$s <a href="%2$s">%3$s</a>%4$s <span class="modal-kit-widget__rate">%5$s</span></p>',
					esc_html( (string) ( $line['label'] ?? '' ) ),
					esc_url( (string) ( $line['url'] ?? '' ) ),
					esc_html( (string) $line['title'] ),
					esc_html( (string) ( $line['text'] ?? '' ) ),
					esc_html( (string) ( $line['rate'] ?? '' ) )
				);
			}
		}

		if ( $data['errors'] ) {
			$count = count( $data['errors'] );
			$text  = 1 === $count
				? $data['errors'][0]
				/* translators: %d: number of problems. */
				: sprintf( _n( '%d problem needs a look', '%d problems need a look', $count, 'modal-kit' ), $count );

			echo '<p class="modal-kit-widget__line is-error"><span class="modal-kit-widget__mark" aria-hidden="true">!</span> <a href="' . esc_url( $data['urls']['problems'] ) . '">' . esc_html( $text ) . '</a></p>';
		}

		echo '<p class="modal-kit-widget__actions"><a class="button button-primary" href="' . esc_url( $data['urls']['dashboard'] ) . '">' . esc_html__( 'Open Dashboard', 'modal-kit' ) . '</a>';

		if ( $data['urls']['add'] ) {
			echo ' <a class="button" href="' . esc_url( $data['urls']['add'] ) . '">' . esc_html__( 'Add New Modal', 'modal-kit' ) . '</a>';
		}

		/**
		 * Fires after the widget's buttons, for an add-on's own links.
		 *
		 * @param array<string, mixed> $data Widget data.
		 */
		do_action( 'modal_kit_dashboard_widget_actions', $data );

		echo '</p></div>';
		echo '<style>.modal-kit-widget__stats{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin:0 0 12px}.modal-kit-widget__stats li{margin:0;display:flex;flex-direction:column}.modal-kit-widget__stats strong{font-size:22px;line-height:1.3;font-weight:600}.modal-kit-widget__stats span{color:#646970}.modal-kit-widget__line{margin:0 0 8px}.modal-kit-widget__rate{color:#00a32a;font-weight:600}.modal-kit-widget__line.is-error a{color:#b32d2e}.modal-kit-widget__mark{display:inline-flex;align-items:center;justify-content:center;width:16px;height:16px;border-radius:50%;background:#d63638;color:#fff;font-size:11px;font-weight:700}.modal-kit-widget__actions{display:flex;flex-wrap:wrap;gap:8px;margin:12px 0 0}@media screen and (max-width:782px){.modal-kit-widget__actions .button{min-height:44px;line-height:42px}}</style>';
	}
}
