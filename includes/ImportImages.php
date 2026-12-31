<?php
/**
 * Images in imported modals.
 *
 * @package ModalKit
 */

namespace ModalKit;

use WP_HTML_Tag_Processor;

defined( 'ABSPATH' ) || exit;

/**
 * Copies the images an imported modal shows into the Media Library and points
 * its blocks at the copies, so the modal doesn't depend on the site the file
 * came from. An image that can't be copied keeps its address.
 */
final class ImportImages {

	/**
	 * Attachment meta holding the address an image was copied from. The same
	 * key as WordPress's media_sideload_image().
	 */
	const SOURCE_META = '_source_url';

	/**
	 * Seconds one download may take.
	 */
	const TIMEOUT = 10;

	/**
	 * Seconds after which no more downloads start, so an import with many
	 * images finishes before the server stops it.
	 */
	const BUDGET = 15;

	/**
	 * File extension of each image type that can be copied.
	 */
	const EXTENSIONS = array(
		'image/jpeg' => 'jpg',
		'image/png'  => 'png',
		'image/gif'  => 'gif',
		'image/webp' => 'webp',
		'image/avif' => 'avif',
	);

	/**
	 * Attachment ID by address, 0 when an image couldn't be copied.
	 *
	 * @var array<string, int>
	 */
	private $ids = array();

	/**
	 * Images added to the Media Library.
	 *
	 * @var int
	 */
	private $copied = 0;

	/**
	 * When the first download started.
	 *
	 * @var float
	 */
	private $started = 0.0;

	/**
	 * How many images were added, and how many still load from elsewhere.
	 *
	 * @return array{copied: int, failed: int}
	 */
	public function result() {
		return array(
			'copied' => $this->copied,
			'failed' => count( array_keys( $this->ids, 0, true ) ),
		);
	}

	/**
	 * Copies the images in a modal's content.
	 *
	 * @param string $content Block markup, already cleaned.
	 * @return string The same markup, with the copies' addresses and IDs.
	 */
	public function localize( $content ) {
		$blocks  = parse_blocks( $content );
		$changed = false;

		foreach ( $blocks as $i => $block ) {
			$blocks[ $i ] = $this->block( $block, $changed );
		}

		return $changed ? serialize_blocks( $blocks ) : $content;
	}

	/**
	 * Copies the images of a block and the blocks inside it.
	 *
	 * @param array<string, mixed> $block   Parsed block.
	 * @param bool                 $changed Set to true when an address changed.
	 * @return array<string, mixed>
	 */
	private function block( $block, &$changed ) {
		$name = (string) $block['blockName'];
		$id   = 0;

		foreach ( $block['innerContent'] as $i => $html ) {
			if ( is_string( $html ) ) {
				$block['innerContent'][ $i ] = $this->html( $html, $name, $id, $changed );
			}
		}

		$block['innerHTML'] = implode( '', array_filter( $block['innerContent'], 'is_string' ) );

		// A Cover keeps its image's address in its settings too.
		if ( 'core/cover' === $name && 'video' !== ( $block['attrs']['backgroundType'] ?? '' ) && is_string( $block['attrs']['url'] ?? null ) ) {
			$copy = $this->copy( $this->setting( $block['attrs']['url'] ) );

			if ( $copy ) {
				$id                    = $copy;
				$block['attrs']['url'] = (string) wp_get_attachment_url( $copy );
				$changed               = true;
			}
		}

		if ( $id && in_array( $name, array( 'core/image', 'core/cover' ), true ) ) {
			$block['attrs']['id'] = $id;
		} elseif ( $id && isset( $block['attrs']['mediaId'] ) ) {
			$block['attrs']['mediaId'] = $id;
		}

		// The background image of a Group and other blocks with that setting.
		$background = $block['attrs']['style']['background']['backgroundImage'] ?? null;

		if ( is_array( $background ) && is_string( $background['url'] ?? null ) ) {
			$copy = $this->copy( $this->setting( $background['url'] ) );

			if ( $copy ) {
				$block['attrs']['style']['background']['backgroundImage'] = array_merge(
					$background,
					array(
						'url' => (string) wp_get_attachment_url( $copy ),
						'id'  => $copy,
					)
				);

				$changed = true;
			}
		}

		foreach ( $block['innerBlocks'] as $i => $inner ) {
			$block['innerBlocks'][ $i ] = $this->block( $inner, $changed );
		}

		return $block;
	}

	/**
	 * An address from a block's settings. Cleaning them writes & as &amp;.
	 *
	 * @param string $url Address.
	 * @return string
	 */
	private function setting( $url ) {
		return wp_specialchars_decode( $url );
	}

	/**
	 * Copies the images in a piece of a block's HTML.
	 *
	 * @param string $html    HTML.
	 * @param string $name    Block name.
	 * @param int    $id      Set to the ID of the block's own image.
	 * @param bool   $changed Set to true when an address changed.
	 * @return string
	 */
	private function html( $html, $name, &$id, &$changed ) {
		$tags = new WP_HTML_Tag_Processor( $html );

		while ( $tags->next_tag() ) {
			$tag = $tags->get_tag();

			if ( 'IMG' === $tag ) {
				$alt  = $tags->get_attribute( 'alt' );
				$copy = $this->copy( $tags->get_attribute( 'src' ), is_string( $alt ) ? $alt : '' );

				if ( $copy ) {
					$id      = $copy;
					$changed = true;
					$tags->set_attribute( 'src', (string) wp_get_attachment_url( $copy ) );
					$this->image_class( $tags, $name, $copy );
				}
			} elseif ( 'VIDEO' === $tag ) {
				$copy = $this->copy( $tags->get_attribute( 'poster' ) );

				if ( $copy ) {
					$changed = true;
					$tags->set_attribute( 'poster', (string) wp_get_attachment_url( $copy ) );
				}
			} elseif ( 'A' === $tag && 'core/image' === $name ) {
				// An image that links to its full size.
				$href = $tags->get_attribute( 'href' );
				$path = is_string( $href ) ? (string) wp_parse_url( $href, PHP_URL_PATH ) : '';
				$copy = preg_match( '/\.(jpe?g|png|gif|webp|avif)$/i', $path ) ? $this->copy( $href ) : 0;

				if ( $copy ) {
					$changed = true;
					$tags->set_attribute( 'href', (string) wp_get_attachment_url( $copy ) );
				}
			}

			$style = $tags->get_attribute( 'style' );

			if ( is_string( $style ) && false !== stripos( $style, 'url(' ) ) {
				$new = (string) preg_replace_callback(
					'/url\(\s*(["\']?)(.+?)\1\s*\)/i',
					function ( $found ) use ( &$id ) {
						$copy = $this->copy( $found[2] );

						if ( ! $copy ) {
							return $found[0];
						}

						$id = $copy;

						return 'url(' . $found[1] . wp_get_attachment_url( $copy ) . $found[1] . ')';
					},
					$style
				);

				if ( $new !== $style ) {
					$changed = true;
					$tags->set_attribute( 'style', $new );

					// A Cover with a fixed or repeated background has no img.
					if ( 'core/cover' === $name ) {
						$this->image_class( $tags, $name, $id );
					}
				}
			}
		}

		return $tags->get_updated_html();
	}

	/**
	 * Gives an image the class its block saves for the attachment. The editor
	 * calls a block invalid when the class and the ID don't match.
	 *
	 * @param WP_HTML_Tag_Processor $tags Processor, on the image.
	 * @param string                $name Block name.
	 * @param int                   $id   Attachment ID.
	 * @return void
	 */
	private function image_class( WP_HTML_Tag_Processor $tags, $name, $id ) {
		$class = $tags->get_attribute( 'class' );
		$class = is_string( $class ) ? $class : '';

		if ( preg_match( '/\bwp-image-\d+\b/', $class ) ) {
			$tags->set_attribute( 'class', (string) preg_replace( '/\bwp-image-\d+\b/', 'wp-image-' . $id, $class ) );
		} elseif ( in_array( $name, array( 'core/image', 'core/cover' ), true ) ) {
			$tags->add_class( 'wp-image-' . $id );
		}
	}

	/**
	 * The Media Library's copy of an image, made when there isn't one.
	 *
	 * @param mixed  $url Address.
	 * @param string $alt Alternative text, for a new copy.
	 * @return int Attachment ID, or 0 to leave the address as it is.
	 */
	private function copy( $url, $alt = '' ) {
		if ( ! is_string( $url ) || ! preg_match( '#^https?://#i', $url ) || $this->is_local( $url ) ) {
			return 0;
		}

		if ( ! isset( $this->ids[ $url ] ) ) {
			$id = $this->existing( $url );

			if ( ! $id ) {
				$id = $this->download( $url, $alt );

				$this->copied += $id ? 1 : 0;
			}

			$this->ids[ $url ] = $id;
		}

		return $this->ids[ $url ];
	}

	/**
	 * Whether an image is already in this site's uploads.
	 *
	 * @param string $url Address.
	 * @return bool
	 */
	private function is_local( $url ) {
		$uploads = trailingslashit( (string) wp_get_upload_dir()['baseurl'] );

		return 0 === strpos( set_url_scheme( $url, 'https' ), set_url_scheme( $uploads, 'https' ) );
	}

	/**
	 * An image copied before from the same address.
	 *
	 * @param string $url Address.
	 * @return int Attachment ID, or 0.
	 */
	private function existing( $url ) {
		$found = get_posts(
			array(
				'post_type'      => 'attachment',
				'post_status'    => 'inherit',
				'posts_per_page' => 1,
				'fields'         => 'ids',
				'meta_key'       => self::SOURCE_META, // phpcs:ignore WordPress.DB.SlowDBQuery.slow_db_query_meta_key -- Only during an import.
				'meta_value'     => $url, // phpcs:ignore WordPress.DB.SlowDBQuery.slow_db_query_meta_value -- Only during an import.
			)
		);
		$id    = $found ? (int) $found[0] : 0;

		return $id && wp_attachment_is_image( $id ) && file_exists( (string) get_attached_file( $id ) ) ? $id : 0;
	}

	/**
	 * Downloads an image into the Media Library.
	 *
	 * @param string $url Address.
	 * @param string $alt Alternative text.
	 * @return int Attachment ID, or 0.
	 */
	private function download( $url, $alt ) {
		if ( ! current_user_can( 'upload_files' ) ) {
			return 0;
		}

		if ( ! $this->started ) {
			$this->started = microtime( true );
		} elseif ( microtime( true ) - $this->started > self::BUDGET ) {
			return 0;
		}

		require_once ABSPATH . 'wp-admin/includes/file.php';
		require_once ABSPATH . 'wp-admin/includes/media.php';
		require_once ABSPATH . 'wp-admin/includes/image.php';

		// Refuses addresses inside the server's own network.
		$file = download_url( $url, self::TIMEOUT );

		if ( is_wp_error( $file ) ) {
			return 0;
		}

		// From what's in the file, not its name: the address may have no
		// extension, or the wrong one.
		$mime = (string) wp_get_image_mime( $file );

		if ( ! isset( self::EXTENSIONS[ $mime ] ) ) {
			wp_delete_file( $file );

			return 0;
		}

		$name = sanitize_file_name( pathinfo( rawurldecode( (string) wp_parse_url( $url, PHP_URL_PATH ) ), PATHINFO_FILENAME ) );
		$name = '' !== $name ? $name : 'modal-image';
		$id   = media_handle_sideload(
			array(
				'name'     => $name . '.' . self::EXTENSIONS[ $mime ],
				'tmp_name' => $file,
			)
		);

		if ( is_wp_error( $id ) ) {
			wp_delete_file( $file );

			return 0;
		}

		add_post_meta( $id, self::SOURCE_META, wp_slash( $url ) );

		if ( '' !== $alt ) {
			add_post_meta( $id, '_wp_attachment_image_alt', wp_slash( sanitize_text_field( $alt ) ) );
		}

		return $id;
	}
}
