/**
 * Results on the free plan: sample tiles, a daily chart and top modals,
 * dimmed under a centered card.
 */
import { __, sprintf } from '@wordpress/i18n';

import sample from './sample.json';
import { External, ProBadge, SampleLabel, UpgradeButton } from './parts';
import { modalName, money, number, rate } from './names';

/**
 * The page.
 *
 * @param {Object} props      Props.
 * @param {Object} props.data Page data.
 * @return {Element} Page.
 */
export default function Results( { data } ) {
	const { tiles, perDay, top } = sample.results;
	const max = Math.max( ...perDay.map( ( [ shown ] ) => shown ) );

	return (
		<>
			<div className="modal-kit-pro-preview__head">
				<h1>{ __( 'Results', 'modal-kit' ) }</h1>
				<SampleLabel />
				<div
					className="modal-kit-pro-preview__tools"
					aria-hidden="true"
				>
					<span className="modal-kit-pro-preview__fake-select">
						{ __( 'All modals', 'modal-kit' ) }
					</span>
					<span className="modal-kit-pro-preview__fake-select">
						{ __( 'Last 30 days', 'modal-kit' ) }
					</span>
					<span className="modal-kit-pro-preview__fake-button">
						{ __( 'Export CSV', 'modal-kit' ) }
					</span>
				</div>
			</div>
			<div className="modal-kit-pro-preview__stage is-card">
				<div
					className="modal-kit-pro-preview__sample"
					aria-hidden="true"
					inert=""
				>
					<div className="modal-kit-sample-tiles">
						<div>
							<span>{ __( 'Times shown', 'modal-kit' ) }</span>
							<strong>{ number( tiles.shown ) }</strong>
							<span>
								{ sprintf(
									/* translators: %s: number of visitors. */
									__( 'to %s visitors', 'modal-kit' ),
									number( tiles.visitors )
								) }
							</span>
						</div>
						<div>
							<span>{ __( 'Converted', 'modal-kit' ) }</span>
							<strong>{ number( tiles.converted ) }</strong>
							<span className="is-up">
								{ rate(
									( tiles.converted / tiles.shown ) * 100
								) }
								{ ' · ▲ ' }
								{ sprintf(
									/* translators: %s: percentage points. */
									__( '%s pts', 'modal-kit' ),
									tiles.convertedChange
								) }
							</span>
						</div>
						<div>
							<span>{ __( 'Sign-ups', 'modal-kit' ) }</span>
							<strong>{ number( tiles.signups ) }</strong>
							<span>
								{ sprintf(
									/* translators: %s: number delivered. */
									__( '%s delivered', 'modal-kit' ),
									number( tiles.delivered )
								) }
							</span>
						</div>
						<div>
							<span>{ __( 'Coupon revenue', 'modal-kit' ) }</span>
							<strong>{ money( tiles.revenue ) }</strong>
							<span>
								{ sprintf(
									/* translators: 1: number of orders, 2: average order. */
									__( '%1$s orders · %2$s avg', 'modal-kit' ),
									number( tiles.orders ),
									money( tiles.revenue / tiles.orders, 2 )
								) }
							</span>
						</div>
					</div>
					<div className="modal-kit-sample-columns">
						<div className="modal-kit-sample-card">
							<h2>{ __( 'Per day', 'modal-kit' ) }</h2>
							<div className="modal-kit-sample-chart">
								{ perDay.map(
									( [ shown, converted ], index ) => (
										<span
											key={ index }
											style={ {
												height: `${ ( shown / max ) * 100 }%`,
											} }
										>
											<span
												style={ {
													height: `${ ( converted / shown ) * 100 }%`,
												} }
											/>
										</span>
									)
								) }
							</div>
						</div>
						<div className="modal-kit-sample-card">
							<h2>
								{ __( 'Top modals by revenue', 'modal-kit' ) }
							</h2>
							<ul className="modal-kit-sample-list">
								{ top.map( ( item ) => (
									<li key={ item.modal }>
										<span>{ modalName( item.modal ) }</span>
										<strong>
											{ item.revenue
												? money( item.revenue )
												: '—' }
										</strong>
									</li>
								) ) }
							</ul>
						</div>
					</div>
				</div>
				<div
					className="modal-kit-pro-preview__card"
					role="region"
					aria-labelledby="modal-kit-pro-preview-title"
				>
					<p className="modal-kit-pro-preview__kicker">
						<ProBadge /> { __( 'Modal Kit Pro', 'modal-kit' ) }
					</p>
					<h2 id="modal-kit-pro-preview-title">
						{ __( 'See what every modal earns', 'modal-kit' ) }
					</h2>
					<p>
						{ __(
							'Results turns times shown into outcomes: who signed up, who used the code, and what they spent.',
							'modal-kit'
						) }
					</p>
					<ul className="modal-kit-pro-preview__ticks">
						<li>
							{ __(
								'Conversions and sign-ups per modal',
								'modal-kit'
							) }
						</li>
						<li>
							{ __(
								'Coupon revenue from WooCommerce orders',
								'modal-kit'
							) }
						</li>
						<li>
							{ __(
								'Daily chart, date ranges and CSV export',
								'modal-kit'
							) }
						</li>
					</ul>
					<div className="modal-kit-pro-preview__actions">
						<UpgradeButton data={ data } />
						<External href={ data.compareUrl }>
							{ __( 'Compare plans', 'modal-kit' ) }
						</External>
					</div>
					<p className="modal-kit-pro-preview__small">
						{ __( 'You’re looking at sample data.', 'modal-kit' ) }{ ' ' }
						{ __( 'Already bought Pro?', 'modal-kit' ) }{ ' ' }
						<External href={ data.accountUrl }>
							{ __( 'Download the add-on', 'modal-kit' ) }
						</External>
					</p>
				</div>
			</div>
		</>
	);
}
