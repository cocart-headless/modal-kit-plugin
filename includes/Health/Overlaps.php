<?php
/**
 * Modals that compete for the same page.
 *
 * @package ModalKit
 */

namespace ModalKit\Health;

use DateTimeImmutable;
use ModalKit\Admin\ModalList;
use ModalKit\Layouts;
use ModalKit\Meta;
use ModalKit\PostType;
use ModalKit\Render;
use ModalKit\Rules;
use ModalKit\Settings;
use WP_Post;

defined( 'ABSPATH' ) || exit;

/**
 * Finds modals that open by themselves on the same page while the site lets
 * only so many do that per page (Settings → General → Auto-open limit), and
 * builds the Dashboard's 30-day timeline.
 *
 * Pages are sampled, not crawled: any page (for modals shown on the entire
 * site), the homepage, and every page or section a modal lists. Targeting by
 * post type is decided while a page renders, so it isn't sampled.
 */
final class Overlaps {

	/**
	 * Path that stands for "any other page".
	 */
	const ANY_PAGE = '/modal-kit-any-page/';

	/**
	 * What decides whether a modal competes: its rules, layout and dates.
	 *
	 * @param WP_Post $post Modal.
	 * @return array<string, mixed>
	 */
	public static function facts( WP_Post $post ) {
		$rules    = Meta::get( $post->ID, 'rules' );
		$block    = Render::find_modal_block( parse_blocks( $post->post_content ) );
		$resolved = Layouts::resolve( $block ? $block['attrs'] : array() );
		$covers   = (bool) $resolved['modal'];
		$triggers = (array) Meta::get( $post->ID, 'triggers' );
		$start    = strtotime( (string) $rules['schedule']['start'] );
		$end      = strtotime( (string) $rules['schedule']['end'] );

		if ( 'future' === $post->post_status ) {
			$start = max( (int) $start, (int) strtotime( $post->post_date_gmt . ' UTC' ) );
		}

		// An inline modal without triggers shows as the page loads.
		$auto = $triggers || 'inline' === $resolved['layout'];

		/**
		 * Filters whether a modal opens by itself, for the overlap checks. An
		 * add-on that decides when it opens returns false.
		 *
		 * @param bool    $auto Whether it does.
		 * @param WP_Post $post Modal.
		 */
		$auto = (bool) apply_filters( 'modal_kit_opens_by_itself', $auto, $post );

		return array(
			'id'         => $post->ID,
			'title'      => html_entity_decode( get_the_title( $post ), ENT_QUOTES, 'UTF-8' ),
			'status'     => $post->post_status,
			'rules'      => $rules,
			'layout'     => $resolved['layout'],
			'covers'     => $covers,
			'auto'       => $auto,
			'concurrent' => ! $covers && (bool) Meta::get( $post->ID, 'allow_concurrent' ),
			'always'     => 'always' === ( $rules['frequency']['mode'] ?? '' ),
			'devices'    => array_values( (array) $rules['devices'] ),
			'start'      => $start ? (int) $start : 0,
			'end'        => $end ? (int) $end : 0,
		);
	}

	/**
	 * The pages to try: any page, the homepage, then every page and section
	 * the modals list.
	 *
	 * @param array<int, array<string, mixed>> $modals Facts.
	 * @return array<int, array{path: string, object: int, where: string, any: bool}>
	 */
	public static function pages( array $modals ) {
		$front = 'page' === get_option( 'show_on_front' ) ? (int) get_option( 'page_on_front' ) : 0;
		$pages = array(
			array(
				'path'   => self::ANY_PAGE,
				'object' => 0,
				'where'  => '',
				'any'    => true,
			),
			array(
				'path'   => '/',
				'object' => $front,
				'where'  => __( 'on the homepage', 'modal-kit' ),
				'any'    => false,
			),
		);
		$seen  = array( self::ANY_PAGE => true );

		if ( $front ) {
			$seen[ 'post:' . $front ] = true;
		}
		$seen['/'] = true;

		foreach ( $modals as $modal ) {
			foreach ( (array) $modal['rules']['showOn']['include'] as $entry ) {
				$entry = trim( (string) $entry );
				$page  = self::page_for( $entry );

				if ( $page && ! isset( $seen[ $page['key'] ] ) ) {
					$seen[ $page['key'] ] = true;
					unset( $page['key'] );
					$pages[] = $page;
				}
			}
		}

		return $pages;
	}

	/**
	 * A sample page for one include entry ("post:12", "/shop/" or "/shop/*").
	 *
	 * @param string $entry Entry.
	 * @return array{key: string, path: string, object: int, where: string, any: bool}|null
	 */
	private static function page_for( $entry ) {
		if ( '' === $entry ) {
			return null;
		}

		if ( preg_match( '/^post:(\d+)$/', $entry, $match ) ) {
			$id   = (int) $match[1];
			$link = get_permalink( $id );

			if ( ! $link ) {
				return null;
			}

			return array(
				'key'    => 'post:' . $id,
				'path'   => Rules::normalize_path( $link ),
				'object' => $id,
				/* translators: %s: page title. */
				'where'  => sprintf( __( 'on %s', 'modal-kit' ), html_entity_decode( get_the_title( $id ), ENT_QUOTES, 'UTF-8' ) ),
				'any'    => false,
			);
		}

		$section = '*' === substr( $entry, -1 );
		$path    = Rules::normalize_path( $section ? rtrim( $entry, '*' ) : $entry );
		$object  = (int) url_to_postid( home_url( $path ) );

		// A page also listed as "post:12" is the same page.
		if ( $section ) {
			$key = $path . '*';
		} else {
			$key = $object ? 'post:' . $object : $path;
		}

		return array(
			'key'    => $key,
			'path'   => $path,
			'object' => $object,
			'where'  => $section
				/* translators: %s: site path, e.g. /shop/. */
				? sprintf( __( 'under %s', 'modal-kit' ), $path )
				: ( '/' === $path ? __( 'on the homepage', 'modal-kit' ) : sprintf( /* translators: %s: site path, e.g. /contact/. */ __( 'on %s', 'modal-kit' ), $path ) ),
			'any'    => false,
		);
	}

	/**
	 * How many modals may open by themselves on one page (0: no limit).
	 *
	 * @return int
	 */
	public static function limit() {
		return max( 0, (int) Settings::value( 'general', 'autoOpenLimit' ) );
	}

	/**
	 * Groups of modals that would all open by themselves on one page, more
	 * than the limit allows. Modals that open only from links, and those
	 * allowed to show alongside others, never compete.
	 *
	 * @param array<int, array<string, mixed>>                                            $modals Facts of the modals live at one time.
	 * @param array<int, array{path: string, object: int, where: string, any: bool}>|null $pages  Pages to try (default: pages( $modals )).
	 * @return array<int, array{modals: int[], where: string}>
	 */
	public static function conflicts( array $modals, $pages = null ) {
		$limit = self::limit();

		if ( ! $limit ) {
			return array();
		}

		$competing = array_values(
			array_filter(
				$modals,
				static function ( $modal ) {
					return $modal['auto'] && ! $modal['concurrent'];
				}
			)
		);

		if ( count( $competing ) <= $limit ) {
			return array();
		}

		$pages = null === $pages ? self::pages( $modals ) : $pages;
		$found = array();

		foreach ( $pages as $page ) {
			$here = array_values(
				array_filter(
					$competing,
					static function ( $modal ) use ( $page ) {
						return Rules::targets_request( $modal['rules'], $page['path'], $page['object'] );
					}
				)
			);

			foreach ( array( 'desktop', 'tablet', 'mobile' ) as $device ) {
				$group = array();

				foreach ( $here as $modal ) {
					if ( in_array( $device, $modal['devices'], true ) ) {
						$group[] = (int) $modal['id'];
					}
				}

				if ( count( $group ) <= $limit ) {
					continue;
				}

				sort( $group );
				$key = implode( '-', $group );

				if ( isset( $found[ $key ] ) ) {
					continue;
				}

				$found[ $key ] = array(
					'modals' => $group,
					'where'  => $page['any'] ? self::anywhere( $here, $group ) : $page['where'],
				);
			}
		}

		return array_values( $found );
	}

	/**
	 * "on every page" when every modal in the group shows on the entire
	 * site, else "on the same pages".
	 *
	 * @param array<int, array<string, mixed>> $modals Facts.
	 * @param int[]                            $group  IDs in the group.
	 * @return string
	 */
	private static function anywhere( array $modals, array $group ) {
		foreach ( $modals as $modal ) {
			if ( in_array( (int) $modal['id'], $group, true ) && 'all' !== ( $modal['rules']['showOn']['mode'] ?? 'all' ) ) {
				return __( 'on the same pages', 'modal-kit' );
			}
		}

		return __( 'on every page', 'modal-kit' );
	}

	/**
	 * Of a group, the modal that can be allowed alongside the others: one
	 * that doesn't cover the page (a bar, corner or inline modal).
	 *
	 * @param array<int, array<string, mixed>> $modals Facts by ID.
	 * @param int[]                            $group  IDs.
	 * @return int 0 when none.
	 */
	public static function can_allow( array $modals, array $group ) {
		foreach ( $group as $id ) {
			if ( isset( $modals[ $id ] ) && ! $modals[ $id ]['covers'] ) {
				return (int) $id;
			}
		}

		return 0;
	}

	/**
	 * The modals of the next days and where they overlap: one row per modal
	 * that is live, scheduled or a draft, with the days it shows.
	 *
	 * @param int $days How many days, from today.
	 * @return array<string, mixed>
	 */
	public static function schedule( $days = 30 ) {
		$zone  = wp_timezone();
		$today = new DateTimeImmutable( 'today', $zone );
		$first = $today->getTimestamp();
		$last  = $today->modify( '+' . $days . ' days' )->getTimestamp() - 1;
		$posts = get_posts(
			array(
				'post_type'      => PostType::NAME,
				'post_status'    => array( 'publish', 'future', 'draft', 'pending' ),
				'posts_per_page' => 500, // phpcs:ignore WordPress.WP.PostsPerPage.posts_per_page_posts_per_page -- Admin only; sites have a handful of modals.
				'orderby'        => 'title',
				'order'          => 'ASC',
				'no_found_rows'  => true,
			)
		);

		$rows  = array();
		$facts = array();

		foreach ( $posts as $post ) {
			if ( ! $post instanceof WP_Post || ! current_user_can( 'edit_post', $post->ID ) ) {
				continue;
			}

			if ( 'publish' === $post->post_status && ! Meta::get( $post->ID, 'enabled' ) ) {
				continue;
			}

			$modal = self::facts( $post );
			$draft = in_array( $post->post_status, array( 'draft', 'pending' ), true );

			// Ended, or starts after the window.
			if ( ( $modal['end'] && $modal['end'] < $first ) || ( $modal['start'] && $modal['start'] > $last ) ) {
				continue;
			}

			// A draft without dates has no place on the timeline yet.
			$dated = $modal['start'] || $modal['end'];

			$rows[] = array(
				'id'      => $post->ID,
				'title'   => $modal['title'],
				'editUrl' => (string) get_edit_post_link( $post->ID, 'raw' ),
				'status'  => $draft ? 'draft' : ( $modal['start'] > time() ? 'scheduled' : 'live' ),
				'layout'  => $modal['layout'],
				'label'   => ModalList::layout_label( $post ),
				'covers'  => $modal['covers'],
				'from'    => $draft && ! $dated ? '' : wp_date( 'Y-m-d', max( $first, $modal['start'] ) ),
				'to'      => $draft && ! $dated ? '' : ( $modal['end'] && $modal['end'] <= $last ? wp_date( 'Y-m-d', $modal['end'] ) : '' ),
				'starts'  => $modal['start'] > $first ? wp_date( 'Y-m-d H:i', $modal['start'] ) : '',
				'ends'    => $modal['end'] ? wp_date( 'Y-m-d H:i', $modal['end'] ) : '',
			);

			if ( ! $draft ) {
				$facts[ $post->ID ] = $modal;
			}
		}

		return array(
			'from'      => $today->format( 'Y-m-d' ),
			'days'      => (int) $days,
			'limit'     => self::limit(),
			'modals'    => $rows,
			'conflicts' => self::conflicts_by_day( $facts, $today, $days ),
		);
	}

	/**
	 * Conflicts day by day, joined into date ranges.
	 *
	 * @param array<int, array<string, mixed>> $facts Facts by ID.
	 * @param DateTimeImmutable                $today Today, midnight.
	 * @param int                              $days  Days.
	 * @return array<int, array<string, mixed>>
	 */
	private static function conflicts_by_day( array $facts, DateTimeImmutable $today, $days ) {
		if ( ! self::limit() || count( $facts ) < 2 ) {
			return array();
		}

		$pages  = self::pages( array_values( $facts ) );
		$ranges = array();
		$open   = array();

		for ( $i = 0; $i < $days; $i++ ) {
			$day        = $today->modify( '+' . $i . ' days' );
			$start      = $day->getTimestamp();
			$end        = $day->modify( '+1 day' )->getTimestamp() - 1;
			$live       = array_filter(
				$facts,
				static function ( $modal ) use ( $start, $end ) {
					return ( ! $modal['start'] || $modal['start'] <= $end ) && ( ! $modal['end'] || $modal['end'] >= $start );
				}
			);
			$today_keys = array();

			foreach ( self::conflicts( array_values( $live ), $pages ) as $conflict ) {
				$key                = implode( '-', $conflict['modals'] );
				$today_keys[ $key ] = true;

				if ( isset( $open[ $key ] ) ) {
					$ranges[ $open[ $key ] ]['to'] = $day->format( 'Y-m-d' );
					continue;
				}

				$titles = array();
				$always = false;

				foreach ( $conflict['modals'] as $id ) {
					$titles[] = $facts[ $id ]['title'];
					$always   = $always || $facts[ $id ]['always'];
				}

				$ranges[]     = array(
					'modals' => $conflict['modals'],
					'titles' => $titles,
					'where'  => $conflict['where'],
					'from'   => $day->format( 'Y-m-d' ),
					'to'     => $day->format( 'Y-m-d' ),
					'always' => $always,
					'allow'  => self::can_allow( $facts, $conflict['modals'] ),
				);
				$open[ $key ] = count( $ranges ) - 1;
			}

			// A conflict that stopped today starts a new range if it comes back.
			$open = array_intersect_key( $open, $today_keys );
		}

		return $ranges;
	}
}
