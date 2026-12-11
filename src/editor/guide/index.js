/**
 * The editor guide: five short pages the first time someone starts a modal
 * from a template or blank (page one differs for each), shown once per
 * person and opened again from ⋮ Options or the command palette. Add-ons add
 * pages through the JS filter `modalKit.editorGuide.pages`.
 */
import { Guide } from '@wordpress/components';
import { useDispatch, useSelect } from '@wordpress/data';
import { PluginMoreMenuItem, store as editorStore } from '@wordpress/editor';
import { useEffect, useState } from '@wordpress/element';
import { applyFilters } from '@wordpress/hooks';
import { __ } from '@wordpress/i18n';
import { store as noticesStore } from '@wordpress/notices';
import { store as preferencesStore } from '@wordpress/preferences';

import { layoutIcon } from '../../icons/layouts';
import useStarterPatterns from '../pattern-picker/use-starter-patterns';
import { guideTexts } from './pages';
import { patternOf, SHOW_EVENT, START_EVENT, takePending } from './start';

const SCOPE = 'modal-kit';
const SEEN = 'editorGuide';
const SOURCE_META = '_modal_kit_source';

/**
 * A page: its picture, heading and text.
 *
 * @param {Element} image   Picture.
 * @param {string}  heading Heading.
 * @param {string}  text    Text.
 * @return {Object} Guide page.
 */
function page( image, heading, text ) {
	return {
		image,
		content: (
			<>
				<h1 className="modal-kit-guide__heading">{ heading }</h1>
				<p className="modal-kit-guide__text">{ text }</p>
			</>
		),
	};
}

/**
 * The first page's picture: a modal with its text selected.
 *
 * @return {Element} Picture.
 */
function ModalArt() {
	return (
		<div className="modal-kit-guide-art is-modal" aria-hidden="true">
			<div className="modal-kit-guide-art__card">
				<span className="modal-kit-guide-art__eyebrow">
					{ __( 'Autumn sale · ends Sunday', 'modal-kit' ) }
				</span>
				<span className="modal-kit-guide-art__title">
					{ __( '20% off every notebook and pen.', 'modal-kit' ) }
				</span>
				<span className="modal-kit-guide-art__line" />
				<span className="modal-kit-guide-art__buttons">
					<span>{ __( 'Shop the sale', 'modal-kit' ) }</span>
					<span>{ __( 'No thanks', 'modal-kit' ) }</span>
				</span>
			</div>
		</div>
	);
}

/**
 * The blank start's picture: an empty block and the blocks to add.
 *
 * @return {Element} Picture.
 */
function BlankArt() {
	return (
		<div className="modal-kit-guide-art is-blank" aria-hidden="true">
			<div className="modal-kit-guide-art__card">
				<span className="modal-kit-guide-art__prompt">
					<i>+</i>
					{ __( 'Type / to choose a block', 'modal-kit' ) }
				</span>
			</div>
			<div className="modal-kit-guide-art__chips">
				<span>{ __( 'Heading', 'modal-kit' ) }</span>
				<span>{ __( 'Paragraph', 'modal-kit' ) }</span>
				<span>{ __( 'Buttons', 'modal-kit' ) }</span>
				<span>{ __( 'Image', 'modal-kit' ) }</span>
			</div>
		</div>
	);
}

/**
 * The layouts page's picture.
 *
 * @return {Element} Picture.
 */
function LayoutsArt() {
	const shown = [
		[ 'centered', __( 'Centered', 'modal-kit' ) ],
		[ 'corner', __( 'Corner', 'modal-kit' ) ],
		[ 'drawer', __( 'Drawer', 'modal-kit' ) ],
		[ 'sheet', __( 'Sheet', 'modal-kit' ) ],
	];

	return (
		<div className="modal-kit-guide-art" aria-hidden="true">
			<div className="modal-kit-guide-art__chips">
				{ shown.map( ( [ name, label ] ) => (
					<span key={ name }>
						{ layoutIcon( name ) }
						{ label }
					</span>
				) ) }
			</div>
			<span className="modal-kit-guide-art__note">
				{ __( 'And more · change it any time', 'modal-kit' ) }
			</span>
		</div>
	);
}

/**
 * The triggers page's picture.
 *
 * @return {Element} Picture.
 */
function TriggersArt() {
	return (
		<div className="modal-kit-guide-art" aria-hidden="true">
			<div className="modal-kit-guide-art__chips">
				<span>{ __( 'After 8 seconds', 'modal-kit' ) }</span>
				<span>{ __( 'Scroll 50%', 'modal-kit' ) }</span>
				<span>{ __( 'Leaving the page', 'modal-kit' ) }</span>
				<span>{ __( 'Click a link', 'modal-kit' ) }</span>
				<span>{ __( 'Inactive 30s', 'modal-kit' ) }</span>
			</div>
		</div>
	);
}

/**
 * The rules page's picture.
 *
 * @return {Element} Picture.
 */
function WhoArt() {
	return (
		<div className="modal-kit-guide-art is-who" aria-hidden="true">
			<div className="modal-kit-guide-art__card">
				<span>{ __( 'Pages', 'modal-kit' ) }</span>
				<b>{ __( 'All except Checkout', 'modal-kit' ) }</b>
				<span>{ __( 'Devices', 'modal-kit' ) }</span>
				<b>{ __( 'Desktop and mobile', 'modal-kit' ) }</b>
				<span>{ __( 'How often', 'modal-kit' ) }</span>
				<b>{ __( 'Once a week', 'modal-kit' ) }</b>
				<span>{ __( 'Schedule', 'modal-kit' ) }</span>
				<b>{ __( 'Until Sunday 23:59', 'modal-kit' ) }</b>
			</div>
		</div>
	);
}

/**
 * The last page's picture.
 *
 * @return {Element} Picture.
 */
function PublishArt() {
	return (
		<div className="modal-kit-guide-art is-publish" aria-hidden="true">
			<span>{ __( 'Save draft', 'modal-kit' ) }</span>
			<span>{ __( 'Publish', 'modal-kit' ) }</span>
		</div>
	);
}

const ART = {
	modal: ModalArt,
	blank: BlankArt,
	layouts: LayoutsArt,
	triggers: TriggersArt,
	who: WhoArt,
	publish: PublishArt,
};

/**
 * The guide's pages for a start.
 *
 * @param {string} source   template:{name}, blank, or '' when unknown.
 * @param {string} template The template's title, when known.
 * @param {number} limit    Automatic opens per page (0 = no limit).
 * @return {Object[]} Pages.
 */
export function guidePages( source, template, limit ) {
	const pages = guideTexts( source, template, limit ).map(
		( { art, heading, text } ) => {
			const Art = ART[ art ];

			return page( <Art />, heading, text );
		}
	);

	/**
	 * Filters the editor guide's pages.
	 *
	 * @param {Object[]} pages   { image, content } for WordPress's Guide.
	 * @param {Object}   context { source, template }.
	 */
	return applyFilters( 'modalKit.editorGuide.pages', pages, {
		source,
		template,
	} );
}

/**
 * The guide, and its ⋮ Options menu item.
 *
 * @return {Element} Guide.
 */
export default function EditorGuide() {
	const data = window.modalKitEditor ?? {};
	const { seen, source } = useSelect(
		( select ) => ( {
			seen: !! select( preferencesStore ).get( SCOPE, SEEN ),
			source:
				select( editorStore ).getEditedPostAttribute( 'meta' )?.[
					SOURCE_META
				] ?? '',
		} ),
		[]
	);
	const { set } = useDispatch( preferencesStore );
	const { createNotice } = useDispatch( noticesStore );
	const starters = useStarterPatterns();
	const [ open, setOpen ] = useState( null );

	useEffect( () => {
		const start = ( started ) => {
			if ( data.guides && ! seen ) {
				setOpen( { source: started } );
			}
		};
		const onStart = ( event ) => {
			takePending();
			start( event.detail?.source ?? '' );
		};
		const onShow = () => setOpen( { source: '' } );
		const pending = takePending();

		if ( pending !== null ) {
			start( pending );
		}

		window.addEventListener( START_EVENT, onStart );
		window.addEventListener( SHOW_EVENT, onShow );

		return () => {
			window.removeEventListener( START_EVENT, onStart );
			window.removeEventListener( SHOW_EVENT, onShow );
		};
	}, [ seen ] ); // eslint-disable-line react-hooks/exhaustive-deps

	const show = () => setOpen( { source: '' } );
	const current = open?.source || source;
	const template = starters.find(
		( starter ) => starter.name === patternOf( current )
	)?.title;

	return (
		<>
			<PluginMoreMenuItem onClick={ show }>
				{ __( 'Show the Modal Kit guide', 'modal-kit' ) }
			</PluginMoreMenuItem>
			{ open && (
				<Guide
					className="modal-kit-guide"
					contentLabel={ __(
						'Getting started with your modal',
						'modal-kit'
					) }
					finishButtonText={ __( 'Start editing', 'modal-kit' ) }
					onFinish={ () => {
						setOpen( null );
						set( SCOPE, SEEN, true );
						createNotice(
							'info',
							__(
								'Guide closed. Bring it back from ⋮ Options any time.',
								'modal-kit'
							),
							{
								id: 'modal-kit-guide-closed',
								type: 'snackbar',
								actions: [
									{
										label: __( 'Show again', 'modal-kit' ),
										onClick: show,
									},
								],
							}
						);
					} }
					pages={ guidePages(
						current,
						template ?? '',
						Number( data.autoOpenLimit ?? 0 )
					) }
				/>
			) }
		</>
	);
}
