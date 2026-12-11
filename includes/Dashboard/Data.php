<?php
/**
 * The Dashboard's numbers.
 *
 * @package ModalKit
 */

namespace ModalKit\Dashboard;

use DateTimeImmutable;
use ModalKit\Admin\ModalList;
use ModalKit\Layouts;
use ModalKit\Meta;
use ModalKit\PostType;
use ModalKit\Render;
use ModalKit\Usage;
use WP_Post;

defined( 'ABSPATH' ) || exit;

/**
 * Reads the usage counts and the modals for the Dashboard: the summary
 * tiles and the modal table. Days are the site's time zone.
 */
final class Data {

	/**
	 * Date ranges, in days.
	 */
	const RANGES = array(
		'7d'  => 7,
		'30d' => 30,
		'90d' => 90,
	);

	/**
	 * Days in a modal's trend line.
	 */
	const TREND_DAYS = 14;

	/**
	 * Views on each of phones and computers before a modal is suggested for
	 * a bottom sheet.
	 */
	const HINT_MIN_SHOWN = 200;

	/**
	 * Modal statuses the Dashboard lists.
	 */
	const STATUSES = array( 'publish', 'future', 'draft', 'pending', 'private' );

	/**
	 * A range's first and last day (Y-m-d) and its length.
	 *
	 * @param string $range  7d | 30d | 90d | custom.
	 * @param string $from   First day, for custom.
	 * @param string $to     Last day, for custom.
	 * @return array{from: string, to: string, days: int}
	 */
	public static function range( $range, $from = '', $to = '' ) {
		$zone  = wp_timezone();
		$today = new DateTimeImmutable( 'today', $zone );

		if ( 'custom' === $range ) {
			$start = DateTimeImmutable::createFromFormat( '!Y-m-d', (string) $from, $zone );
			$end   = DateTimeImmutable::createFromFormat( '!Y-m-d', (string) $to, $zone );

			if ( $start && $end && $start <= $end ) {
				$end = min( $end, $today );

				return array(
					'from' => $start->format( 'Y-m-d' ),
					'to'   => $end->format( 'Y-m-d' ),
					'days' => (int) $start->diff( $end )->days + 1,
				);
			}

			$range = '30d';
		}

		$days = self::RANGES[ $range ] ?? 30;

		return array(
			'from' => $today->modify( '-' . ( $days - 1 ) . ' days' )->format( 'Y-m-d' ),
			'to'   => $today->format( 'Y-m-d' ),
			'days' => $days,
		);
	}

	/**
	 * The range just before another, of the same length.
	 *
	 * @param array{from: string, to: string, days: int} $range Range.
	 * @return array{from: string, to: string, days: int}
	 */
	public static function previous( $range ) {
		$start = new DateTimeImmutable( $range['from'], wp_timezone() );

		return array(
			'from' => $start->modify( '-' . $range['days'] . ' days' )->format( 'Y-m-d' ),
			'to'   => $start->modify( '-1 day' )->format( 'Y-m-d' ),
			'days' => $range['days'],
		);
	}

	/**
	 * Totals for a range, overall and on phones.
	 *
	 * @param array{from: string, to: string} $range Range.
	 * @return array{armed: int, shown: int, clicks: int, quickCloses: int, mobileShown: int}
	 */
	public static function totals( $range ) {
		global $wpdb;

		// phpcs:ignore WordPress.DB.DirectDatabaseQuery -- The plugin's own table; counts change on every request.
		$row = $wpdb->get_row(
			$wpdb->prepare(
				"SELECT SUM(armed) AS armed, SUM(shown) AS shown, SUM(clicks) AS clicks, SUM(quick_closes) AS quick_closes, SUM(CASE WHEN device = 'mobile' THEN shown ELSE 0 END) AS mobile_shown FROM %i WHERE day BETWEEN %s AND %s",
				Usage::table(),
				$range['from'],
				$range['to']
			),
			ARRAY_A
		);

		$row = is_array( $row ) ? $row : array();

		return array(
			'armed'       => (int) ( $row['armed'] ?? 0 ),
			'shown'       => (int) ( $row['shown'] ?? 0 ),
			'clicks'      => (int) ( $row['clicks'] ?? 0 ),
			'quickCloses' => (int) ( $row['quick_closes'] ?? 0 ),
			'mobileShown' => (int) ( $row['mobile_shown'] ?? 0 ),
		);
	}

	/**
	 * The first day anything was counted, or '' before then.
	 *
	 * @return string
	 */
	public static function counting_since() {
		global $wpdb;

		$suppressed = $wpdb->suppress_errors( true );
		// phpcs:ignore WordPress.DB.DirectDatabaseQuery -- The plugin's own table.
		$day = $wpdb->get_var( $wpdb->prepare( 'SELECT MIN(day) FROM %i', Usage::table() ) );
		$wpdb->suppress_errors( $suppressed );

		return is_string( $day ) ? $day : '';
	}

	/**
	 * How many modals are live, scheduled and in draft.
	 *
	 * @return array{live: int, scheduled: int, drafts: int}
	 */
	public static function modal_counts() {
		$counts = wp_count_posts( PostType::NAME );

		return array(
			'live'      => count( ModalList::ids_for_view( 'active' ) ),
			'scheduled' => count( ModalList::ids_for_view( 'scheduled' ) ) + (int) ( $counts->future ?? 0 ),
			'drafts'    => (int) ( $counts->draft ?? 0 ) + (int) ( $counts->pending ?? 0 ),
		);
	}

	/**
	 * The summary tiles' numbers.
	 *
	 * @param string $range Range name.
	 * @param string $from  First day, for custom.
	 * @param string $to    Last day, for custom.
	 * @return array<string, mixed>
	 */
	public static function summary( $range, $from = '', $to = '' ) {
		$current  = self::range( $range, $from, $to );
		$previous = self::previous( $current );

		$summary = array(
			'range'    => $current,
			'modals'   => self::modal_counts(),
			'totals'   => self::totals( $current ),
			'previous' => self::totals( $previous ),
			'since'    => self::counting_since(),
			'counting' => Usage::counting(),
		);

		/**
		 * Filters the Dashboard's summary numbers, for an add-on that counts
		 * modals itself.
		 *
		 * @param array<string, mixed> $summary Summary.
		 * @param string               $range   Range name.
		 */
		return (array) apply_filters( 'modal_kit_dashboard_summary', $summary, $range );
	}

	/**
	 * Each modal's totals for a range, and its shown count per day for the
	 * last TREND_DAYS days.
	 *
	 * @param array{from: string, to: string} $range Range.
	 * @return array{totals: array<int, array<string, int>>, trend: array<int, array<string, int>>}
	 */
	public static function per_modal( $range ) {
		global $wpdb;

		$trend_range = self::range( 'custom', ( new DateTimeImmutable( 'today', wp_timezone() ) )->modify( '-' . ( self::TREND_DAYS - 1 ) . ' days' )->format( 'Y-m-d' ), Usage::today() );

		// phpcs:disable WordPress.DB.DirectDatabaseQuery -- The plugin's own table; counts change on every request.
		$totals = $wpdb->get_results(
			$wpdb->prepare(
				'SELECT modal_id, SUM(shown) AS shown, SUM(clicks) AS clicks, SUM(quick_closes) AS quick_closes FROM %i WHERE day BETWEEN %s AND %s GROUP BY modal_id',
				Usage::table(),
				$range['from'],
				$range['to']
			),
			ARRAY_A
		);
		$trend  = $wpdb->get_results(
			$wpdb->prepare(
				'SELECT modal_id, day, SUM(shown) AS shown FROM %i WHERE day BETWEEN %s AND %s GROUP BY modal_id, day',
				Usage::table(),
				$trend_range['from'],
				$trend_range['to']
			),
			ARRAY_A
		);
		// phpcs:enable

		$by_modal = array();

		foreach ( (array) $totals as $row ) {
			$by_modal[ (int) $row['modal_id'] ] = array(
				'shown'       => (int) $row['shown'],
				'clicks'      => (int) $row['clicks'],
				'quickCloses' => (int) $row['quick_closes'],
			);
		}

		$days = array();

		foreach ( (array) $trend as $row ) {
			$days[ (int) $row['modal_id'] ][ (string) $row['day'] ] = (int) $row['shown'];
		}

		return array(
			'totals' => $by_modal,
			'trend'  => $days,
		);
	}

	/**
	 * The modal table.
	 *
	 * @param string $range Range name.
	 * @param string $from  First day, for custom.
	 * @param string $to    Last day, for custom.
	 * @return array<int, array<string, mixed>>
	 */
	public static function modals( $range, $from = '', $to = '' ) {
		$current = self::range( $range, $from, $to );
		$numbers = self::per_modal( $current );
		$posts   = get_posts(
			array(
				'post_type'      => PostType::NAME,
				'post_status'    => self::STATUSES,
				'posts_per_page' => 500, // phpcs:ignore WordPress.WP.PostsPerPage.posts_per_page_posts_per_page -- Admin only; sites have a handful of modals.
				'orderby'        => 'title',
				'order'          => 'ASC',
				'no_found_rows'  => true,
			)
		);

		$active    = array_flip( ModalList::ids_for_view( 'active' ) );
		$scheduled = array_flip( ModalList::ids_for_view( 'scheduled' ) );
		$zone      = wp_timezone();
		$today     = new DateTimeImmutable( 'today', $zone );
		$rows      = array();

		foreach ( $posts as $post ) {
			if ( ! $post instanceof WP_Post || ! current_user_can( 'edit_post', $post->ID ) ) {
				continue;
			}

			$trend = array();

			for ( $i = self::TREND_DAYS - 1; $i >= 0; $i-- ) {
				$day     = $today->modify( '-' . $i . ' days' )->format( 'Y-m-d' );
				$trend[] = $numbers['trend'][ $post->ID ][ $day ] ?? 0;
			}

			$rows[] = array(
				'id'      => $post->ID,
				'title'   => html_entity_decode( get_the_title( $post ), ENT_QUOTES, 'UTF-8' ),
				'editUrl' => (string) get_edit_post_link( $post->ID, 'raw' ),
				'status'  => self::status( $post, isset( $active[ $post->ID ] ), isset( $scheduled[ $post->ID ] ) ),
				'starts'  => self::starts( $post ),
				'layout'  => self::layout( $post ),
				'summary' => self::summary_line( $post ),
				'shown'   => $numbers['totals'][ $post->ID ]['shown'] ?? 0,
				'clicks'  => $numbers['totals'][ $post->ID ]['clicks'] ?? 0,
				'trend'   => $trend,
			);
		}

		// Most shown first; the rest by name.
		usort(
			$rows,
			static function ( $a, $b ) {
				$order = $b['shown'] <=> $a['shown'];

				return 0 !== $order ? $order : strnatcasecmp( $a['title'], $b['title'] );
			}
		);

		/**
		 * Filters the Dashboard's modal table, for an add-on that counts
		 * modals itself or adds columns.
		 *
		 * @param array<int, array<string, mixed>>           $rows    Rows.
		 * @param string                                     $range   Range name.
		 * @param array{from: string, to: string, days: int} $current The range's days.
		 */
		return (array) apply_filters( 'modal_kit_dashboard_modals', $rows, $range, $current );
	}

	/**
	 * Times shown on each device class, overall and per modal, with each
	 * modal's click rate on phones and computers. When a modal gets less
	 * than half the click rate on phones that it gets on computers (with at
	 * least HINT_MIN_SHOWN views on each), and covers the page there in a
	 * way other than a bottom sheet, it's suggested for a bottom sheet.
	 *
	 * @param string $range Range name.
	 * @param string $from  First day, for custom.
	 * @param string $to    Last day, for custom.
	 * @return array<string, mixed>
	 */
	public static function devices( $range, $from = '', $to = '' ) {
		global $wpdb;

		$current = self::range( $range, $from, $to );

		// phpcs:ignore WordPress.DB.DirectDatabaseQuery -- The plugin's own table; counts change on every request.
		$results = $wpdb->get_results(
			$wpdb->prepare(
				'SELECT modal_id, device, SUM(shown) AS shown, SUM(clicks) AS clicks FROM %i WHERE day BETWEEN %s AND %s GROUP BY modal_id, device',
				Usage::table(),
				$current['from'],
				$current['to']
			),
			ARRAY_A
		);

		$empty  = array_fill_keys( Usage::DEVICES, 0 );
		$totals = $empty;
		$modals = array();

		foreach ( (array) $results as $row ) {
			$device = (string) $row['device'];
			$id     = (int) $row['modal_id'];

			if ( ! isset( $empty[ $device ] ) ) {
				continue;
			}

			if ( ! isset( $modals[ $id ] ) ) {
				$modals[ $id ] = array(
					'shown'  => $empty,
					'clicks' => $empty,
				);
			}

			$modals[ $id ]['shown'][ $device ]  += (int) $row['shown'];
			$modals[ $id ]['clicks'][ $device ] += (int) $row['clicks'];
		}

		$rows = array();
		$hint = null;
		$gap  = 0.0;

		foreach ( $modals as $id => $numbers ) {
			$post = get_post( $id );

			if ( ! $post instanceof WP_Post || PostType::NAME !== $post->post_type || ! current_user_can( 'edit_post', $id ) || ! array_sum( $numbers['shown'] ) ) {
				continue;
			}

			// Only modals that still exist and this person can edit count.
			foreach ( $numbers['shown'] as $device => $shown ) {
				$totals[ $device ] += $shown;
			}

			$title  = html_entity_decode( get_the_title( $post ), ENT_QUOTES, 'UTF-8' );
			$rows[] = array(
				'id'      => $id,
				'title'   => $title,
				'editUrl' => (string) get_edit_post_link( $id, 'raw' ),
				'shown'   => $numbers['shown'],
				'clicks'  => $numbers['clicks'],
			);

			$phone    = $numbers['shown']['mobile'];
			$computer = $numbers['shown']['desktop'];

			if ( $phone < self::HINT_MIN_SHOWN || $computer < self::HINT_MIN_SHOWN ) {
				continue;
			}

			$phone_rate    = $numbers['clicks']['mobile'] / $phone;
			$computer_rate = $numbers['clicks']['desktop'] / $computer;

			if ( $computer_rate <= 0 || $phone_rate >= $computer_rate / 2 || $computer_rate - $phone_rate <= $gap || ! self::can_be_sheet( $post ) ) {
				continue;
			}

			$gap  = $computer_rate - $phone_rate;
			$hint = array(
				'id'           => $id,
				'title'        => $title,
				'mobileRate'   => $phone_rate,
				'desktopRate'  => $computer_rate,
				'mobileLayout' => self::block_attrs( $post )['mobileLayout'] ?? 'auto',
			);
		}

		usort(
			$rows,
			static function ( $a, $b ) {
				return array_sum( $b['shown'] ) <=> array_sum( $a['shown'] );
			}
		);

		return array(
			'range'  => $current,
			'totals' => $totals,
			'modals' => $rows,
			'hint'   => $hint,
		);
	}

	/**
	 * The Modal block's attributes.
	 *
	 * @param WP_Post $post Modal.
	 * @return array<string, mixed>
	 */
	private static function block_attrs( WP_Post $post ) {
		$block = Render::find_modal_block( parse_blocks( $post->post_content ) );

		return $block ? (array) $block['attrs'] : array();
	}

	/**
	 * Whether a modal covers the page on phones in a way other than a bottom
	 * sheet, so a bottom sheet is worth suggesting.
	 *
	 * @param WP_Post $post Modal.
	 * @return bool
	 */
	public static function can_be_sheet( WP_Post $post ) {
		$resolved = Layouts::resolve( self::block_attrs( $post ) );

		return $resolved['modal'] && 'sheet' !== $resolved['mobile'] && 'video' !== $resolved['layout'];
	}

	/**
	 * A modal's layout and how it opens, e.g. "Centered · Scroll 50%". Only
	 * the first automatic trigger; a modal without one opens from links.
	 *
	 * @param WP_Post $post Modal.
	 * @return string
	 */
	private static function summary_line( WP_Post $post ) {
		$triggers = ModalList::trigger_labels( $post );
		$opens    = $triggers ? $triggers[0] : __( 'Click a link', 'modal-kit' );

		if ( count( $triggers ) > 1 ) {
			/* translators: 1: first trigger, 2: how many more. */
			$opens = sprintf( __( '%1$s +%2$d', 'modal-kit' ), $opens, count( $triggers ) - 1 );
		}

		return ModalList::layout_label( $post ) . ' · ' . $opens;
	}

	/**
	 * A modal's status: live, scheduled, ended, off, draft or private.
	 *
	 * @param WP_Post $post      Modal.
	 * @param bool    $active    Whether it's in the Active view.
	 * @param bool    $scheduled Whether its schedule starts later.
	 * @return string
	 */
	private static function status( WP_Post $post, $active, $scheduled ) {
		if ( 'future' === $post->post_status || $scheduled ) {
			return 'scheduled';
		}

		if ( 'publish' !== $post->post_status ) {
			return 'private' === $post->post_status ? 'private' : 'draft';
		}

		if ( $active ) {
			return 'live';
		}

		return Meta::get( $post->ID, 'enabled' ) ? 'ended' : 'off';
	}

	/**
	 * When a scheduled modal starts (site time, Y-m-d H:i), or ''.
	 *
	 * @param WP_Post $post Modal.
	 * @return string
	 */
	private static function starts( WP_Post $post ) {
		if ( 'future' === $post->post_status ) {
			return substr( $post->post_date, 0, 16 );
		}

		$start = (string) ( Meta::get( $post->ID, 'rules' )['schedule']['start'] ?? '' );
		$time  = '' !== $start ? strtotime( $start ) : false;

		return $time && $time > time() ? wp_date( 'Y-m-d H:i', $time ) : '';
	}

	/**
	 * A modal's layout name.
	 *
	 * @param WP_Post $post Modal.
	 * @return string
	 */
	private static function layout( WP_Post $post ) {
		$block = Render::find_modal_block( parse_blocks( $post->post_content ) );

		return (string) Layouts::resolve( $block ? $block['attrs'] : array() )['layout'];
	}
}
