<?php
/**
 * Tests for copying an imported modal's images into the Media Library.
 *
 * @package ModalKit
 */

use ModalKit\ImportImages;
use ModalKit\PostType;
use ModalKit\Rest\Tools;

/**
 * @covers \ModalKit\ImportImages
 * @covers \ModalKit\Rest\Tools
 */
class ImportImagesTest extends WP_UnitTestCase {

	/**
	 * Addresses asked for.
	 *
	 * @var string[]
	 */
	private $requests = array();

	public function set_up() {
		parent::set_up();
		wp_set_current_user( self::factory()->user->create( array( 'role' => 'administrator' ) ) );
		$this->requests = array();
		add_filter( 'pre_http_request', array( $this, 'respond' ), 10, 3 );
	}

	public function tear_down() {
		$this->remove_added_uploads();
		parent::tear_down();
	}

	/**
	 * Answers downloads without a network: a real image, unless the address
	 * says otherwise.
	 *
	 * @param mixed                $response Response.
	 * @param array<string, mixed> $args     Request.
	 * @param string               $url      Address.
	 * @return mixed
	 */
	public function respond( $response, $args, $url ) {
		// Left to WordPress, which refuses these before asking.
		if ( preg_match( '#^http://\d#', $url ) ) {
			return $response;
		}

		$this->requests[] = $url;
		$missing          = false !== strpos( $url, 'missing' );

		if ( ! $missing ) {
			$fake = false !== strpos( $url, 'fake' );
			file_put_contents( $args['filename'], $fake ? '<?php echo "not an image";' : file_get_contents( DIR_TESTDATA . '/images/canola.jpg' ) ); // phpcs:ignore WordPress.WP.AlternativeFunctions
		}

		return array(
			'headers'  => array(),
			'body'     => '',
			'cookies'  => array(),
			'filename' => $args['filename'],
			'response' => array(
				'code'    => $missing ? 404 : 200,
				'message' => $missing ? 'Not Found' : 'OK',
			),
		);
	}

	/**
	 * Imports one modal.
	 *
	 * @param string               $inner  Blocks inside the modal.
	 * @param array<string, mixed> $params More request parameters.
	 * @return array{0: array<string, mixed>, 1: string} Result, and the saved content.
	 */
	private function import( $inner, $params = array() ) {
		$request = new WP_REST_Request( 'POST', '/modal-kit/v1/import' );
		$request->set_body_params(
			$params + array(
				'data' => array(
					'plugin' => 'modal-kit',
					'modals' => array(
						array(
							'slug'    => 'pictures',
							'title'   => 'Pictures',
							'content' => '<!-- wp:modal-kit/modal -->' . $inner . '<!-- /wp:modal-kit/modal -->',
						),
					),
				),
			)
		);
		$result = rest_get_server()->dispatch( $request )->get_data();

		return array( $result, get_page_by_path( 'pictures', OBJECT, PostType::NAME )->post_content );
	}

	/**
	 * An Image block.
	 *
	 * @param string $url Address.
	 * @return string
	 */
	private function image( $url ) {
		return '<!-- wp:image --><figure class="wp-block-image"><img src="' . $url . '" alt="A beach" /></figure><!-- /wp:image -->';
	}

	/**
	 * The attachments copied, oldest first.
	 *
	 * @return int[]
	 */
	private function copies() {
		return get_posts(
			array(
				'post_type'   => 'attachment',
				'post_status' => 'any',
				'numberposts' => -1,
				'fields'      => 'ids',
				'orderby'     => 'ID',
				'order'       => 'ASC',
			)
		);
	}

	public function test_an_image_is_copied_and_the_block_uses_the_copy() {
		list( $result, $content ) = $this->import( $this->image( 'https://other.test/beach.jpg' ) );

		$this->assertSame(
			array(
				'copied' => 1,
				'failed' => 0,
			),
			$result['images']
		);

		$ids = $this->copies();
		$this->assertCount( 1, $ids );
		$this->assertSame( 'A beach', get_post_meta( $ids[0], '_wp_attachment_image_alt', true ) );
		$this->assertStringNotContainsString( 'other.test', $content );
		$this->assertStringContainsString( '<!-- wp:image {"id":' . $ids[0] . '} -->', $content );
		$this->assertStringContainsString( 'src="' . wp_get_attachment_url( $ids[0] ) . '"', $content );
		$this->assertStringContainsString( 'wp-image-' . $ids[0], $content );
	}

	public function test_an_id_from_the_other_site_is_replaced() {
		list( , $content ) = $this->import(
			'<!-- wp:image {"id":987654,"sizeSlug":"large"} --><figure class="wp-block-image size-large"><a href="https://other.test/full.jpg"><img src="https://other.test/full-1024x683.jpg" alt="" class="wp-image-987654"/></a></figure><!-- /wp:image -->'
			. '<!-- wp:media-text {"mediaId":987654,"mediaType":"image"} --><div class="wp-block-media-text"><figure class="wp-block-media-text__media"><img src="https://other.test/side.jpg" alt="" class="wp-image-987654 size-full"/></figure><div class="wp-block-media-text__content"><!-- wp:paragraph --><p>Hi</p><!-- /wp:paragraph --></div></div><!-- /wp:media-text -->'
		);

		$this->assertStringNotContainsString( '987654', $content );
		$this->assertStringNotContainsString( 'other.test', $content );
		$this->assertStringContainsString( ' size-full', $content );
		$this->assertCount( 3, $this->copies() );
	}

	public function test_covers_backgrounds_and_posters() {
		list( $result, $content ) = $this->import(
			'<!-- wp:cover {"url":"https://other.test/cover.jpg","id":5,"dimRatio":50} --><div class="wp-block-cover"><img class="wp-block-cover__image-background wp-image-5" alt="" src="https://other.test/cover.jpg" data-object-fit="cover"/><span aria-hidden="true" class="wp-block-cover__background has-background-dim"></span><div class="wp-block-cover__inner-container"><!-- wp:paragraph --><p>Hi</p><!-- /wp:paragraph --></div></div><!-- /wp:cover -->'
			. '<!-- wp:cover {"url":"https://other.test/fixed.jpg","id":6,"hasParallax":true} --><div class="wp-block-cover has-parallax"><div class="wp-block-cover__image-background wp-image-6 has-parallax" style="background-position:50% 50%;background-image:url(https://other.test/fixed.jpg)"></div><div class="wp-block-cover__inner-container"></div></div><!-- /wp:cover -->'
			. '<!-- wp:group {"style":{"background":{"backgroundImage":{"url":"https://other.test/group.jpg","id":7,"source":"file"}}}} --><div class="wp-block-group"></div><!-- /wp:group -->'
			. '<!-- wp:video --><figure class="wp-block-video"><video controls poster="https://other.test/poster.jpg" src="https://other.test/film.mp4"></video></figure><!-- /wp:video -->'
		);

		$this->assertSame( 4, $result['images']['copied'] );

		foreach ( array( 'cover', 'fixed', 'group', 'poster' ) as $name ) {
			$this->assertStringNotContainsString( 'other.test/' . $name, $content );
		}

		// Videos aren't copied.
		$this->assertStringContainsString( 'https://other.test/film.mp4', $content );
		$this->assertDoesNotMatchRegularExpression( '/"id":[567][,}]|wp-image-[56]\b/', $content );
	}

	public function test_the_same_image_is_copied_once() {
		$twice = $this->image( 'https://other.test/same.jpg' ) . $this->image( 'https://other.test/same.jpg' );

		$this->assertSame( 1, $this->import( $twice )[0]['images']['copied'] );
		$this->assertCount( 1, $this->requests );

		// Importing the file again uses the copy that's there.
		list( $result, $content ) = $this->import( $twice, array( 'replace' => true ) );
		$this->assertSame( 0, $result['images']['copied'] );
		$this->assertSame( 0, $result['images']['failed'] );
		$this->assertCount( 1, $this->copies() );
		$this->assertStringNotContainsString( 'other.test', $content );
	}

	public function test_an_address_without_an_extension() {
		list( , $content ) = $this->import( $this->image( 'https://other.test/photo-123?w=960&amp;fm=jpg' ) );

		$this->assertSame( array( 'https://other.test/photo-123?w=960&fm=jpg' ), $this->requests );
		$this->assertStringEndsWith( 'photo-123.jpg', wp_get_attachment_url( $this->copies()[0] ) );
		$this->assertStringNotContainsString( 'other.test', $content );
	}

	public function test_a_cover_whose_address_has_an_ampersand_is_copied_once() {
		list( $result, $content ) = $this->import(
			'<!-- wp:cover {"url":"https://other.test/photo?w=640\u0026fm=jpg"} --><div class="wp-block-cover"><img class="wp-block-cover__image-background" alt="" src="https://other.test/photo?w=640&amp;fm=jpg" data-object-fit="cover" /><div class="wp-block-cover__inner-container"></div></div><!-- /wp:cover -->'
		);
		$url                      = wp_get_attachment_url( $this->copies()[0] );

		$this->assertSame( 1, $result['images']['copied'] );
		$this->assertSame( $url, parse_blocks( $content )[0]['innerBlocks'][0]['attrs']['url'] );
		$this->assertStringContainsString( 'src="' . $url . '"', $content );
	}

	public function test_what_cannot_be_copied_keeps_its_address() {
		$blocks                   = $this->image( 'https://other.test/missing.jpg' ) . $this->image( 'https://other.test/fake.jpg' );
		list( $result, $content ) = $this->import( $blocks );

		$this->assertSame( 1, $result['created'] );
		$this->assertSame(
			array(
				'copied' => 0,
				'failed' => 2,
			),
			$result['images']
		);
		$this->assertSame( array(), $this->copies() );
		$this->assertStringContainsString( $blocks, $content );
	}

	public function test_images_can_be_left_where_they_are() {
		$block                    = $this->image( 'https://other.test/beach.jpg' );
		list( $result, $content ) = $this->import( $block, array( 'images' => false ) );

		$this->assertSame( array(), $this->requests );
		$this->assertSame( 0, $result['images']['failed'] );
		$this->assertStringContainsString( $block, $content );
	}

	public function test_a_skipped_modal_downloads_nothing() {
		$this->import( '' );
		$result = $this->import( $this->image( 'https://other.test/beach.jpg' ) )[0];

		$this->assertSame( 1, $result['skipped'] );
		$this->assertSame( array(), $this->requests );
	}

	public function test_images_already_in_this_sites_uploads_stay() {
		$content = $this->image( wp_get_upload_dir()['baseurl'] . '/2026/12/here.jpg' );
		$images  = new ImportImages();

		$this->assertSame( $content, $images->localize( $content ) );
		$this->assertSame( array(), $this->requests );
	}

	public function test_addresses_inside_the_servers_network_are_refused() {
		$images  = new ImportImages();
		$content = $this->image( 'http://127.0.0.1/admin.jpg' ) . $this->image( 'http://192.168.1.1/router.jpg' );

		$this->assertSame( $content, $images->localize( $content ) );
		$this->assertSame( 2, $images->result()['failed'] );
		$this->assertSame( array(), $this->copies() );
	}

	public function test_someone_who_cannot_upload_copies_nothing() {
		wp_set_current_user( self::factory()->user->create( array( 'role' => 'subscriber' ) ) );
		$images = new ImportImages();
		$images->localize( $this->image( 'https://other.test/beach.jpg' ) );

		$this->assertSame( array(), $this->requests );
		$this->assertSame( 1, $images->result()['failed'] );
	}
}
