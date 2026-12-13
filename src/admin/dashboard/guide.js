/**
 * The Dashboard guide: three short pages on the first visit, shown once per
 * person (saved in their WordPress preferences, so it follows them across
 * browsers). Settings → Dashboard can turn guides off, or show them again.
 */
import { Guide } from '@wordpress/components';
import { useDispatch, useSelect } from '@wordpress/data';
import { useEffect, useState } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import { store as preferencesStore } from '@wordpress/preferences';

export const SCOPE = 'modal-kit';
export const SEEN = 'dashboardGuide';

/**
 * The first page's picture: three numbers over a short list.
 *
 * @return {Element} Picture.
 */
function Glance() {
	return (
		<div className="modal-kit-guide-art is-glance" aria-hidden="true">
			<div className="modal-kit-guide-art__card is-tiles">
				<span>
					<small>{ __( 'Live', 'modal-kit' ) }</small>4
				</span>
				<span>
					<small>{ __( 'Shown', 'modal-kit' ) }</small>18,240
				</span>
				<span>
					<small>{ __( 'Clicks', 'modal-kit' ) }</small>6.2%
				</span>
			</div>
			<div className="modal-kit-guide-art__card is-list">
				<span>
					<b>{ __( 'Autumn sale', 'modal-kit' ) }</b>7.4%
				</span>
				<span>
					<b>{ __( 'Welcome offer', 'modal-kit' ) }</b>5.1%
				</span>
				<span>
					<b>{ __( 'Newsletter', 'modal-kit' ) }</b>4.8%
				</span>
			</div>
		</div>
	);
}

/**
 * The second page's picture: Screen Options.
 *
 * @return {Element} Picture.
 */
function Options() {
	const rows = [
		[ __( 'Summary tiles', 'modal-kit' ), true ],
		[ __( 'Your modals', 'modal-kit' ), true ],
		[ __( 'Needs a look', 'modal-kit' ), true ],
		[ __( 'Your setup', 'modal-kit' ), false ],
	];

	return (
		<div className="modal-kit-guide-art is-options" aria-hidden="true">
			<div className="modal-kit-guide-art__card">
				<b>{ __( 'Screen Options', 'modal-kit' ) }</b>
				{ rows.map( ( [ label, on ] ) => (
					<span key={ label } className={ on ? 'is-on' : '' }>
						<i />
						{ label }
					</span>
				) ) }
			</div>
		</div>
	);
}

/**
 * The third page's picture: a problem in Needs a look.
 *
 * @return {Element} Picture.
 */
function Flag() {
	return (
		<div className="modal-kit-guide-art is-flag" aria-hidden="true">
			<div className="modal-kit-guide-art__card">
				<i>!</i>
				<span>
					<b>{ __( 'Two modals on the homepage', 'modal-kit' ) }</b>
					{ __(
						'Autumn sale and Welcome offer both wait to open there.',
						'modal-kit'
					) }
				</span>
			</div>
		</div>
	);
}

/**
 * The pages.
 *
 * @return {Object[]} Guide pages.
 */
function pages() {
	return [
		{
			image: <Glance />,
			content: (
				<>
					<h1 className="modal-kit-guide__heading">
						{ __( 'Everything at a glance', 'modal-kit' ) }
					</h1>
					<p className="modal-kit-guide__text">
						{ __(
							'What’s live, how often each modal is shown and how often people click its buttons. Numbers start the first time a visitor sees a modal.',
							'modal-kit'
						) }
					</p>
				</>
			),
		},
		{
			image: <Options />,
			content: (
				<>
					<h1 className="modal-kit-guide__heading">
						{ __( 'Make it yours', 'modal-kit' ) }
					</h1>
					<p className="modal-kit-guide__text">
						{ __(
							'Open Screen Options (Customize on a phone) to choose the panels and numbers you want here, and to move them around. Each person sets up their own.',
							'modal-kit'
						) }
					</p>
				</>
			),
		},
		{
			image: <Flag />,
			content: (
				<>
					<h1 className="modal-kit-guide__heading">
						{ __( 'We’ll flag anything odd', 'modal-kit' ) }
					</h1>
					<p className="modal-kit-guide__text">
						{ __(
							'If two modals compete for the same page, a trigger never fires, or a modal is about to go live, it shows up under “Needs a look”.',
							'modal-kit'
						) }
					</p>
				</>
			),
		},
	];
}

/**
 * The guide, when this person hasn't seen it, or when asked for.
 *
 * @param {Object}  props         Props.
 * @param {boolean} props.enabled Guides are on (Settings → Dashboard).
 * @param {boolean} props.asked   Opened from a link or the command palette.
 * @return {Element|null} Guide.
 */
export default function DashboardGuide( { enabled, asked } ) {
	const seen = useSelect(
		( select ) => !! select( preferencesStore ).get( SCOPE, SEEN ),
		[]
	);
	const { set } = useDispatch( preferencesStore );
	const [ open, setOpen ] = useState( asked || ( enabled && ! seen ) );

	useEffect( () => {
		const show = () => setOpen( true );

		window.addEventListener( 'modal-kit-show-guide', show );

		return () => window.removeEventListener( 'modal-kit-show-guide', show );
	}, [] );

	if ( ! open ) {
		return null;
	}

	return (
		<Guide
			className="modal-kit-guide"
			contentLabel={ __( 'About the Modal Kit Dashboard', 'modal-kit' ) }
			finishButtonText={ __( 'Got it', 'modal-kit' ) }
			onFinish={ () => {
				setOpen( false );
				set( SCOPE, SEEN, true );
			} }
			pages={ pages() }
		/>
	);
}
