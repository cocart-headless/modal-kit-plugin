/**
 * Access: which roles can see results, edit, publish, pause and change
 * settings. The boxes are saved, counted and discarded by the page's save
 * bar, with the settings.
 */
import { __, sprintf } from '@wordpress/i18n';
import { CheckboxControl, Notice } from '@wordpress/components';
import { useContext, useMemo } from '@wordpress/element';

import { AccessContext } from './access-context';
import { Section } from './components';
import { columns, summary, toggle } from './access-model';

/**
 * The note under a box a role can't use.
 *
 * @param {string} needs WordPress capability the role lacks.
 * @return {string} Note.
 */
function needsNote( needs ) {
	return sprintf(
		/* translators: %s: a WordPress capability, such as edit_posts. */
		__( 'Needs %s', 'modal-kit' ),
		needs
	);
}

export default function Access() {
	const { roles, setRoles, enforced } = useContext( AccessContext );
	const cols = useMemo( columns, [] );

	const change = ( name, cap, checked ) =>
		setRoles( ( rows ) =>
			rows.map( ( role ) =>
				role.name === name
					? { ...role, caps: toggle( role.caps, cap, checked ) }
					: role
			)
		);

	const line = summary( roles );

	return (
		<Section
			id="modal-kit-card-access"
			title={ __( 'Who can do what', 'modal-kit' ) }
			description={ __(
				'Lets someone run your shop’s modals or read results without full admin rights. Uses WordPress capabilities, so role editor plugins see them too.',
				'modal-kit'
			) }
		>
			<div className="modal-kit-access" id="modal-kit-row-access">
				{ ! enforced && (
					<Notice status="warning" isDismissible={ false }>
						{ __(
							'Modal Kit is still updating this site’s data, so these permissions aren’t checked yet. Reload this page in a minute.',
							'modal-kit'
						) }
					</Notice>
				) }
				<table className="modal-kit-access__table">
					<thead>
						<tr>
							<th scope="col">{ __( 'Role', 'modal-kit' ) }</th>
							{ cols.map( ( col ) => (
								<th scope="col" key={ col.cap }>
									{ col.label }
								</th>
							) ) }
						</tr>
					</thead>
					<tbody>
						{ roles.map( ( role ) => (
							<tr
								key={ role.name }
								className={
									role.locked ? 'is-locked' : undefined
								}
							>
								<th scope="row">
									<strong>{ role.label }</strong>
									{ role.locked && (
										<span className="modal-kit-access__note">
											{ __(
												'Always has every permission',
												'modal-kit'
											) }
										</span>
									) }
								</th>
								{ cols.map( ( col ) => {
									const needs = role.limits?.[ col.cap ];

									return (
										<td key={ col.cap }>
											<CheckboxControl
												__nextHasNoMarginBottom
												label={
													<>
														<span className="modal-kit-access__cap">
															{ col.label }
														</span>
														<span className="screen-reader-text">
															{ ' ' +
																sprintf(
																	/* translators: %s: role name. */
																	__(
																		'for %s',
																		'modal-kit'
																	),
																	role.label
																) }
														</span>
													</>
												}
												help={
													needs
														? needsNote( needs )
														: undefined
												}
												checked={
													!! role.caps[ col.cap ]
												}
												disabled={
													role.locked || !! needs
												}
												onChange={ ( checked ) =>
													change(
														role.name,
														col.cap,
														checked
													)
												}
											/>
										</td>
									);
								} ) }
							</tr>
						) ) }
					</tbody>
				</table>
				{ line && (
					<p className="modal-kit-access__summary">{ line }</p>
				) }
			</div>
		</Section>
	);
}
