/**
 * General: how often modals open by themselves, who never gets them, and
 * the links that open a modal.
 */
import { __ } from '@wordpress/i18n';
import {
	Button,
	CheckboxControl,
	Notice,
	SelectControl,
	TextControl,
} from '@wordpress/components';

import { Choices, Help, Row, Section, useSettingsTab } from './components';
import { RECOMMENDED, frequencySummary, isRisky } from './model';

export default function General() {
	const [ general, update ] = useSettingsTab( 'general' );
	const roles = window.modalKitSettings?.roles ?? [];
	const risky = isRisky( general );
	const examples = [
		general.linkHash && `/shop/#${ general.linkPrefix }autumn-sale`,
		general.linkQuery && '/shop/?modal=autumn-sale',
	].filter( Boolean );

	return (
		<>
			<Section
				id="modal-kit-card-frequency"
				title={ __( 'How often modals open', 'modal-kit' ) }
				description={ __(
					'Applies to modals that open by themselves (on a timer, scroll or exit). Modals opened from a link or button always open.',
					'modal-kit'
				) }
			>
				{ risky && (
					<Notice
						status="warning"
						isDismissible={ false }
						className="modal-kit-recommend"
						actions={ [
							{
								label: __( 'Use recommended', 'modal-kit' ),
								onClick: () => update( RECOMMENDED ),
								variant: 'secondary',
							},
						] }
					>
						<strong>
							{ __(
								'Visitors may see the same modal on every page.',
								'modal-kit'
							) }
						</strong>{ ' ' }
						{ __(
							'There’s no limit, and closed modals aren’t remembered. Recommended: 1 per page view, remembered in the browser.',
							'modal-kit'
						) }
					</Notice>
				) }
				<Row
					label={ __( 'Auto-open limit', 'modal-kit' ) }
					htmlFor="modal-kit-limit"
					anchor="modal-kit-row-limit"
				>
					<SelectControl
						__next40pxDefaultSize
						__nextHasNoMarginBottom
						id="modal-kit-limit"
						value={ String( general.autoOpenLimit ) }
						options={ [
							{
								value: '1',
								label: __(
									'1 per page view (recommended)',
									'modal-kit'
								),
							},
							{
								value: '2',
								label: __( '2 per page view', 'modal-kit' ),
							},
							{
								value: '3',
								label: __( '3 per page view', 'modal-kit' ),
							},
							{
								value: '0',
								label: __( 'No limit', 'modal-kit' ),
							},
						] }
						onChange={ ( limit ) =>
							update( { autoOpenLimit: parseInt( limit, 10 ) } )
						}
					/>
				</Row>
				<Row
					label={ __( 'Time between modals', 'modal-kit' ) }
					htmlFor="modal-kit-cooldown"
					anchor="modal-kit-row-cooldown"
				>
					<div className="modal-kit-inline-field">
						<TextControl
							__next40pxDefaultSize
							__nextHasNoMarginBottom
							id="modal-kit-cooldown"
							type="number"
							min={ 0 }
							max={ 3600 }
							className="small-text"
							aria-describedby="modal-kit-cooldown-help"
							value={ general.cooldown }
							onChange={ ( cooldown ) =>
								update( {
									cooldown: Math.min(
										3600,
										Math.max(
											0,
											parseInt( cooldown, 10 ) || 0
										)
									),
								} )
							}
						/>
						<span>{ __( 'seconds', 'modal-kit' ) }</span>
					</div>
					<p className="description" id="modal-kit-cooldown-help">
						{ __(
							'Stops two modals from opening one after the other, on any page.',
							'modal-kit'
						) }
					</p>
				</Row>
				<Row
					label={ __( 'Remember closed modals', 'modal-kit' ) }
					anchor="modal-kit-row-remember"
				>
					<Choices
						label={ __( 'Remember closed modals', 'modal-kit' ) }
						name="modal-kit-remember"
						selected={ general.remember }
						options={ [
							{
								value: 'browser',
								label: __( 'In the browser', 'modal-kit' ),
								help: __(
									'Uses localStorage. No cookies, nothing personal.',
									'modal-kit'
								),
								recommended: true,
							},
							{
								value: 'none',
								label: __( 'Don’t remember', 'modal-kit' ),
								help: __(
									'Modals can open again on every page view. Useful only for testing.',
									'modal-kit'
								),
							},
						] }
						onChange={ ( remember ) => update( { remember } ) }
					/>
					<Help>
						{ __(
							'Changing a modal’s content resets what browsers remember about it.',
							'modal-kit'
						) }
					</Help>
				</Row>
				<div className="modal-kit-summary" aria-live="polite">
					{ frequencySummary( general ) }
				</div>
			</Section>

			<Section
				id="modal-kit-card-roles"
				title={ __( 'Who doesn’t see modals', 'modal-kit' ) }
				description={ __(
					'Logged-in people with these roles don’t get modals that open by themselves. Previews and links still work for them.',
					'modal-kit'
				) }
			>
				<Row
					label={ __( 'Roles', 'modal-kit' ) }
					anchor="modal-kit-row-roles"
				>
					<div
						className="modal-kit-chips"
						role="group"
						aria-label={ __( 'Roles', 'modal-kit' ) }
					>
						{ roles.map( ( role ) => {
							const on = general.hideForRoles.includes(
								role.slug
							);

							return (
								<Button
									key={ role.slug }
									className="modal-kit-chip"
									aria-pressed={ on }
									isPressed={ on }
									onClick={ () =>
										update( {
											hideForRoles: on
												? general.hideForRoles.filter(
														( slug ) =>
															slug !== role.slug
													)
												: [
														...general.hideForRoles,
														role.slug,
													],
										} )
									}
									__next40pxDefaultSize
								>
									{ role.name }
								</Button>
							);
						} ) }
					</div>
				</Row>
			</Section>

			<Section
				id="modal-kit-card-links"
				title={ __( 'Links that open a modal', 'modal-kit' ) }
				description={ __(
					'Any link or button on your site can open a modal by its slug.',
					'modal-kit'
				) }
			>
				<Row
					label={ __( 'Modal links', 'modal-kit' ) }
					anchor="modal-kit-row-links"
				>
					<CheckboxControl
						__nextHasNoMarginBottom
						label={ __( '#anchor links', 'modal-kit' ) }
						checked={ general.linkHash }
						onChange={ ( linkHash ) => update( { linkHash } ) }
					/>
					<CheckboxControl
						__nextHasNoMarginBottom
						label={ __( '?modal= in the address', 'modal-kit' ) }
						help={ __(
							'Lets you link to a modal from emails and other sites.',
							'modal-kit'
						) }
						checked={ general.linkQuery }
						onChange={ ( linkQuery ) => update( { linkQuery } ) }
					/>
				</Row>
				<Row
					label={ __( 'Link prefix', 'modal-kit' ) }
					htmlFor="modal-kit-prefix"
					anchor="modal-kit-row-prefix"
				>
					<TextControl
						__next40pxDefaultSize
						__nextHasNoMarginBottom
						id="modal-kit-prefix"
						className="regular-text"
						value={ general.linkPrefix }
						onChange={ ( linkPrefix ) =>
							update( {
								linkPrefix: linkPrefix
									.toLowerCase()
									.replace( /[^a-z0-9-]/g, '' ),
							} )
						}
					/>
					<p className="modal-kit-examples">
						{ examples.length
							? examples.map( ( example ) => (
									<code key={ example }>{ example }</code>
								) )
							: __(
									'Modals only open from their triggers.',
									'modal-kit'
								) }
					</p>
					<Help>
						{ __(
							'Avoids clashes with heading anchors. Leave empty to use the slug alone.',
							'modal-kit'
						) }
					</Help>
				</Row>
			</Section>
		</>
	);
}
