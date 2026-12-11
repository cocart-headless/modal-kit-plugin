/**
 * Submissions on the free plan: a sample log that fades into the upgrade
 * message.
 */
import { __ } from '@wordpress/i18n';

import sample from './sample.json';
import { External, ProBadge, SampleLabel, UpgradeButton } from './parts';
import { modalName, sampleDate } from './names';

/**
 * The page.
 *
 * @param {Object} props      Props.
 * @param {Object} props.data Page data.
 * @return {Element} Page.
 */
export default function Submissions( { data } ) {
	const status = {
		delivered: __( 'Delivered', 'modal-kit' ),
		retrying: __( 'Retrying', 'modal-kit' ),
	};

	return (
		<>
			<div className="modal-kit-pro-preview__head">
				<h1>{ __( 'Submissions', 'modal-kit' ) }</h1>
				<SampleLabel />
			</div>
			<div className="modal-kit-pro-preview__stage is-fade">
				<div
					className="modal-kit-pro-preview__sample"
					aria-hidden="true"
					inert=""
				>
					<table className="modal-kit-sample-table">
						<thead>
							<tr>
								<th>{ __( 'Time', 'modal-kit' ) }</th>
								<th>{ __( 'Modal', 'modal-kit' ) }</th>
								<th>{ __( 'Email', 'modal-kit' ) }</th>
								<th>{ __( 'Service', 'modal-kit' ) }</th>
								<th>{ __( 'Status', 'modal-kit' ) }</th>
							</tr>
						</thead>
						<tbody>
							{ sample.submissions.map( ( row ) => (
								<tr key={ row.time }>
									<td>{ sampleDate( row.time, true ) }</td>
									<td className="is-modal">
										{ modalName( row.modal ) }
									</td>
									<td>{ row.email }</td>
									<td>{ row.service }</td>
									<td
										className={ `is-status is-${ row.status }` }
									>
										{ status[ row.status ] }
									</td>
								</tr>
							) ) }
						</tbody>
					</table>
				</div>
				<div
					className="modal-kit-pro-preview__fade"
					role="region"
					aria-labelledby="modal-kit-pro-preview-title"
				>
					<h2 id="modal-kit-pro-preview-title">
						<ProBadge />{ ' ' }
						{ __(
							'Collect emails inside your modals',
							'modal-kit'
						) }
					</h2>
					<p>
						{ __(
							'Form blocks send sign-ups to Kit, Mailchimp, MailPoet and more. Every one is logged here, and failed deliveries retry on their own.',
							'modal-kit'
						) }
					</p>
					<div className="modal-kit-pro-preview__actions">
						<UpgradeButton data={ data } />
						<External href={ data.formsUrl }>
							{ __( 'See the form block', 'modal-kit' ) }
						</External>
					</div>
				</div>
			</div>
		</>
	);
}
