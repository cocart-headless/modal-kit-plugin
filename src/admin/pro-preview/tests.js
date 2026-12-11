/**
 * A/B Tests on the free plan: a notice banner on top, sample tests below,
 * "New test" disabled.
 */
import { __, sprintf } from '@wordpress/i18n';

import sample from './sample.json';
import { External, ProBadge, SampleLabel, UpgradeButton } from './parts';
import { modalName, rate, sampleDate, variantName } from './names';

/**
 * A test's state line, e.g. "Running · 12 days".
 *
 * @param {Object} test Test.
 * @return {string} Text.
 */
function stateLine( test ) {
	if ( test.state === 'finished' ) {
		return sprintf(
			/* translators: %s: date. */
			__( 'Finished %s', 'modal-kit' ),
			sampleDate( test.ended )
		);
	}

	return sprintf(
		/* translators: %d: number of days. */
		__( 'Running · %d days', 'modal-kit' ),
		test.days
	);
}

/**
 * A test's verdict.
 *
 * @param {Object} verdict Verdict.
 * @return {string} Text.
 */
function verdictLine( verdict ) {
	switch ( verdict.state ) {
		case 'leads':
			return sprintf(
				/* translators: 1: variant letter, 2: lift in percent, 3: confidence in percent. */
				__( '%1$s leads by %2$d%% · %3$d%% confident', 'modal-kit' ),
				verdict.leader,
				verdict.lift,
				verdict.confidence
			);
		case 'won':
			return sprintf(
				/* translators: %s: variant letter. */
				__( '%s won · now shown to everyone', 'modal-kit' ),
				verdict.leader
			);
		default:
			return sprintf(
				/* translators: %d: confidence in percent. */
				__( 'Too close to call · %d%% confident', 'modal-kit' ),
				verdict.confidence
			);
	}
}

/**
 * The page.
 *
 * @param {Object} props      Props.
 * @param {Object} props.data Page data.
 * @return {Element} Page.
 */
export default function Tests( { data } ) {
	return (
		<>
			<div
				className="modal-kit-pro-preview__banner"
				role="region"
				aria-labelledby="modal-kit-pro-preview-title"
			>
				<ProBadge />
				<div>
					<h2 id="modal-kit-pro-preview-title">
						{ __( 'A/B testing is part of Pro', 'modal-kit' ) }
					</h2>
					<p>
						{ __(
							'Test up to 4 versions of any modal. The winner can be shown to everyone once the result is clear. Below is an example.',
							'modal-kit'
						) }
					</p>
				</div>
				<div className="modal-kit-pro-preview__actions">
					<UpgradeButton data={ data } />
					<External href={ data.learnUrl }>
						{ __( 'Learn more', 'modal-kit' ) }
					</External>
				</div>
			</div>
			<div className="modal-kit-pro-preview__head">
				<h1>{ __( 'A/B Tests', 'modal-kit' ) }</h1>
				<span
					className="modal-kit-pro-preview__fake-button is-disabled"
					aria-hidden="true"
				>
					{ __( 'New test', 'modal-kit' ) }
				</span>
				<SampleLabel />
			</div>
			<div
				className="modal-kit-pro-preview__sample"
				aria-hidden="true"
				inert=""
			>
				{ sample.tests.map( ( test ) => {
					const best = Math.max(
						...test.variants.map( ( v ) => v.rate )
					);

					return (
						<div
							className="modal-kit-sample-card modal-kit-sample-test"
							key={ test.modal }
						>
							<div className="modal-kit-sample-test__head">
								<h2>
									{ modalName( test.modal ) } ·{ ' ' }
									{ variantName( test.subject ) }
								</h2>
								<span>{ stateLine( test ) }</span>
							</div>
							{ test.variants.map( ( variant ) => (
								<div
									className="modal-kit-sample-test__row"
									key={ variant.letter }
								>
									<span>
										{ variant.letter } ·{ ' ' }
										{ variantName( variant.name ) }
									</span>
									<span className="modal-kit-sample-bar">
										<span
											className={
												variant.rate === best
													? 'is-best'
													: ''
											}
											style={ {
												width: `${ ( variant.rate / best ) * 100 }%`,
											} }
										/>
									</span>
									<strong>{ rate( variant.rate ) }</strong>
								</div>
							) ) }
							<p
								className={ `modal-kit-sample-test__verdict${
									test.verdict.state === 'close'
										? ''
										: ' is-up'
								}` }
							>
								{ verdictLine( test.verdict ) }
							</p>
						</div>
					);
				} ) }
			</div>
		</>
	);
}
