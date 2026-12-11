/**
 * Pro: what Pro adds, and the switch that hides every Pro tip.
 */
import { __ } from '@wordpress/i18n';
import { ExternalLink, ToggleControl } from '@wordpress/components';

import { Row, Section, useSettingsTab } from './components';

const FEATURES = [
	[ __( '9 layouts, 8 triggers, all rules', 'modal-kit' ), true ],
	[ __( 'Multi-step modals', 'modal-kit' ), false ],
	[ __( 'Form blocks + 13 integrations', 'modal-kit' ), false ],
	[ __( 'WooCommerce templates & triggers', 'modal-kit' ), false ],
	[ __( 'Pro template collections', 'modal-kit' ), false ],
	[ __( 'Games: spin, scratch, pick a gift, slots', 'modal-kit' ), false ],
	[ __( 'Results and analytics services', 'modal-kit' ), false ],
];

export default function Pro() {
	const [ pro, update ] = useSettingsTab( 'pro' );
	const data = window.modalKitSettings ?? {};

	return (
		<>
			<Section
				id="modal-kit-card-pro"
				title={ __( 'What Pro adds', 'modal-kit' ) }
				actions={
					<ExternalLink
						href={ data.proUrl }
						className="button button-primary"
					>
						{ __( 'Get Pro', 'modal-kit' ) }
					</ExternalLink>
				}
			>
				<table className="widefat striped modal-kit-pro-table">
					<thead>
						<tr>
							<th scope="col">
								{ __( 'Feature', 'modal-kit' ) }
							</th>
							<th scope="col">{ __( 'Free', 'modal-kit' ) }</th>
							<th scope="col">{ __( 'Pro', 'modal-kit' ) }</th>
						</tr>
					</thead>
					<tbody>
						{ FEATURES.map( ( [ feature, free ] ) => (
							<tr key={ feature }>
								<td>{ feature }</td>
								<td>
									{ free ? (
										<span
											aria-label={ __(
												'Included',
												'modal-kit'
											) }
										>
											✓
										</span>
									) : (
										<span
											aria-label={ __(
												'Not included',
												'modal-kit'
											) }
										>
											—
										</span>
									) }
								</td>
								<td>
									<span
										aria-label={ __(
											'Included',
											'modal-kit'
										) }
									>
										✓
									</span>
								</td>
							</tr>
						) ) }
					</tbody>
				</table>
				<p className="modal-kit-pro-links">
					{ __( 'Already bought it?', 'modal-kit' ) }{ ' ' }
					<ExternalLink href={ data.accountUrl }>
						{ __(
							'Download the add-on from your account',
							'modal-kit'
						) }
					</ExternalLink>
				</p>
			</Section>

			<Section
				id="modal-kit-card-pro-tips"
				title={ __( 'Pro tips', 'modal-kit' ) }
			>
				<Row
					label={ __( 'In the admin', 'modal-kit' ) }
					anchor="modal-kit-row-pro-tips"
				>
					<ToggleControl
						__nextHasNoMarginBottom
						label={ __(
							'Show Pro features in menus and pickers',
							'modal-kit'
						) }
						help={ __(
							'Turn off to hide every PRO badge, popover and Pro collection, for all users.',
							'modal-kit'
						) }
						checked={ pro.showProTips }
						onChange={ ( showProTips ) =>
							update( { showProTips } )
						}
					/>
				</Row>
			</Section>
		</>
	);
}
