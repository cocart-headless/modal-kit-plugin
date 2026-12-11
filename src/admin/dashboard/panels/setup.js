/**
 * Your setup: the theme, default style, frequency and accessibility, with
 * Pro's rows on the free plan. Folds into one line on phones.
 */
import { useState } from '@wordpress/element';
import { __ } from '@wordpress/i18n';

/**
 * The PRO label.
 *
 * @return {Element} Badge.
 */
export function ProBadge() {
	return (
		<span className="modal-kit-pro-badge">
			{ __( 'Pro', 'modal-kit' ) }
		</span>
	);
}

/**
 * The rows: the site's own, then Pro's (from its listing).
 *
 * @param {Object} data Page data.
 * @return {Object[]} Rows.
 */
export function setupRows( data ) {
	const items = data.proListings.find(
		( listing ) => listing.key === 'dashboard-items'
	);

	return [
		...data.setup,
		...( items?.setup ?? [] ).map( ( row ) => ( { ...row, pro: true } ) ),
	];
}

/**
 * The panel's content.
 *
 * @param {Object} props         Props.
 * @param {Object} props.context Dashboard context.
 * @return {Element} Content.
 */
export default function SetupPanel( { context } ) {
	const rows = setupRows( context.data );
	const [ open, setOpen ] = useState( false );
	const summary = rows
		.filter( ( row ) => ! row.pro )
		.slice( 1, 3 )
		.map( ( row ) => row.text )
		.join( ' · ' );

	return (
		<div className={ `modal-kit-setup${ open ? ' is-open' : '' }` }>
			<button
				type="button"
				className="modal-kit-setup__fold"
				aria-expanded={ open }
				onClick={ () => setOpen( ! open ) }
			>
				<span>{ summary }</span>
				<span aria-hidden="true">{ open ? '▴' : '▾' }</span>
			</button>
			<ul className="modal-kit-checks">
				{ rows.map( ( row ) => (
					<li
						key={ row.id }
						className={ row.done ? 'is-done' : 'is-todo' }
					>
						<span
							className="modal-kit-checks__mark"
							aria-hidden="true"
						/>
						<span className="screen-reader-text">
							{ row.done
								? __( 'Set up:', 'modal-kit' )
								: __( 'Not set up:', 'modal-kit' ) }
						</span>
						<span className="modal-kit-checks__text">
							<strong>
								{ row.title } { row.pro && <ProBadge /> }
							</strong>
							<span>{ row.text }</span>
						</span>
						{ row.action && row.url && (
							<a
								className="modal-kit-checks__action"
								href={ row.url }
								{ ...( row.pro
									? { target: '_blank', rel: 'noreferrer' }
									: {} ) }
							>
								{ row.action }
							</a>
						) }
					</li>
				) ) }
			</ul>
		</div>
	);
}
