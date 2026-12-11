/**
 * The first-run state: the checklist that picks up where setup left off,
 * starter templates, and a Results card that says why it's empty.
 */
import { Button } from '@wordpress/components';
import { __, sprintf } from '@wordpress/i18n';

import { ProBadge } from './setup';

/**
 * The checklist.
 *
 * @param {Object}     props        Props.
 * @param {Object}     props.data   Page data.
 * @param {() => void} props.onHide Hides it for good.
 * @return {Element} Card.
 */
export function Checklist( { data, onHide } ) {
	const { steps } = data.checklist;
	const done = steps.filter( ( step ) => step.done ).length;
	const next = steps.findIndex( ( step ) => ! step.done );

	return (
		<section
			className="modal-kit-panel modal-kit-checklist"
			aria-labelledby="modal-kit-checklist-title"
		>
			<div className="modal-kit-checklist__head">
				<div>
					<h2 id="modal-kit-checklist-title">
						{ sprintf(
							/* translators: %s: plugin name. */
							__( 'Welcome to %s', 'modal-kit' ),
							'Modal Kit'
						) }
					</h2>
					<p>
						{ sprintf(
							/* translators: 1: steps done, 2: all steps. */
							__( '%1$d of %2$d done.', 'modal-kit' ),
							done,
							steps.length
						) }{ ' ' }
						{ ! data.hasModals &&
							__(
								'Your first modal takes about two minutes.',
								'modal-kit'
							) }
					</p>
				</div>
				<div className="modal-kit-checklist__progress">
					<progress max={ steps.length } value={ done }>
						{ `${ done } / ${ steps.length }` }
					</progress>
					<span aria-hidden="true">{ `${ done } / ${ steps.length }` }</span>
				</div>
			</div>
			<ol className="modal-kit-checklist__steps">
				{ steps.map( ( step, index ) => (
					<li
						key={ step.id }
						className={ [
							step.done ? 'is-done' : '',
							index === next ? 'is-next' : '',
						]
							.filter( Boolean )
							.join( ' ' ) }
					>
						<span
							className="modal-kit-checklist__mark"
							aria-hidden="true"
						>
							{ step.done ? '' : index + 1 }
						</span>
						<div>
							<h3>
								{ step.done && (
									<span className="screen-reader-text">
										{ __( 'Done:', 'modal-kit' ) }{ ' ' }
									</span>
								) }
								{ step.title }
							</h3>
							<p>{ step.text }</p>
							{ index === next && step.actions.length > 0 && (
								<div className="modal-kit-checklist__actions">
									{ step.actions.map( ( action, at ) => (
										<Button
											key={ action.url }
											variant={
												at === 0
													? 'primary'
													: 'secondary'
											}
											href={ action.url }
											__next40pxDefaultSize
										>
											{ action.label }
										</Button>
									) ) }
								</div>
							) }
						</div>
					</li>
				) ) }
			</ol>
			<div className="modal-kit-checklist__foot">
				<Button variant="link" onClick={ onHide }>
					{ __( 'Hide this checklist', 'modal-kit' ) }
				</Button>
			</div>
		</section>
	);
}

/**
 * A starter's small preview: a card with two lines and a button in the
 * theme's colors.
 *
 * @param {Object} props        Props.
 * @param {Object} props.colors Theme colors.
 * @return {Element} Preview.
 */
function StarterPreview( { colors } ) {
	return (
		<span className="modal-kit-starter__preview" aria-hidden="true">
			<span
				className="modal-kit-starter__card"
				style={ { background: colors.base, color: colors.contrast } }
			>
				<span className="is-title" />
				<span className="is-text" />
				<span
					className="is-button"
					style={ { background: colors.button } }
				/>
			</span>
		</span>
	);
}

/**
 * Four starters and, on the free plan, Pro's collections.
 *
 * @param {Object} props      Props.
 * @param {Object} props.data Page data.
 * @return {Element} Section.
 */
export function Starters( { data } ) {
	if ( ! data.starters.length || ! data.can.create ) {
		return null;
	}

	return (
		<section
			className="modal-kit-starters"
			aria-labelledby="modal-kit-starters-title"
		>
			<div className="modal-kit-starters__head">
				<h2 id="modal-kit-starters-title">
					{ __( 'Start from a template', 'modal-kit' ) }
				</h2>
				<a href={ data.urls.add }>
					{ __( 'All templates', 'modal-kit' ) }{ ' ' }
					<span aria-hidden="true">→</span>
				</a>
			</div>
			<ul className="modal-kit-starters__list">
				{ data.starters.map( ( starter ) => (
					<li key={ starter.name }>
						<a
							className={ `modal-kit-starter is-${ starter.kind }` }
							href={ starter.url }
						>
							<StarterPreview colors={ data.colors } />
							<strong>{ starter.title }</strong>
							<span>{ starter.layout }</span>
						</a>
					</li>
				) ) }
				{ data.proListings.length > 0 && (
					<li>
						<div className="modal-kit-starter is-pro">
							<ProBadge />
							<strong>
								{ __( 'Pro collections', 'modal-kit' ) }
							</strong>
							<span>
								{ __(
									'More templates for events, games, shops and studios.',
									'modal-kit'
								) }
							</span>
							<a
								href={ data.urls.templates }
								target="_blank"
								rel="noreferrer"
							>
								{ __( 'Browse', 'modal-kit' ) }
								<span className="screen-reader-text">
									{ __(
										'(opens in a new tab)',
										'modal-kit'
									) }
								</span>
							</a>
						</div>
					</li>
				) }
			</ul>
		</section>
	);
}

/**
 * Results before anything was counted.
 *
 * @return {Element} Card.
 */
export function NoNumbers() {
	return (
		<section
			className="modal-kit-panel modal-kit-no-numbers"
			aria-labelledby="modal-kit-no-numbers-title"
		>
			<div className="modal-kit-panel__header">
				<h2
					className="modal-kit-panel__title"
					id="modal-kit-no-numbers-title"
				>
					{ __( 'Results', 'modal-kit' ) }
				</h2>
			</div>
			<div className="modal-kit-panel__body">
				<span className="modal-kit-no-numbers__bars" aria-hidden="true">
					{ [ 8, 14, 10, 18, 14, 22 ].map( ( height, index ) => (
						<span key={ index } style={ { height } } />
					) ) }
				</span>
				<p className="modal-kit-no-numbers__title">
					{ __( 'No numbers yet', 'modal-kit' ) }
				</p>
				<p>
					{ __(
						'Times shown and button clicks appear here once a modal opens for its first visitor.',
						'modal-kit'
					) }
				</p>
			</div>
		</section>
	);
}
