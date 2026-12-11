/**
 * Dashboard: what feeds the Dashboard page (usage counts and the problem
 * checks behind Needs a look), milestones and guides, and the widget on the
 * WordPress Dashboard.
 */
import { __ } from '@wordpress/i18n';
import apiFetch from '@wordpress/api-fetch';
import { useDispatch } from '@wordpress/data';
import { useState } from '@wordpress/element';
import { store as preferencesStore } from '@wordpress/preferences';
import {
	Button,
	CheckboxControl,
	SelectControl,
	ToggleControl,
} from '@wordpress/components';
import { useCopyToClipboard } from '@wordpress/compose';
import { applyFilters } from '@wordpress/hooks';

import { Choices, Help, Row, Section, useSettingsTab } from './components';

/**
 * Each person's guides, in their WordPress preferences. Add-ons add their
 * own keys through the JS filter `modalKit.guides`.
 *
 * @return {string[]} Preference keys in the modal-kit scope.
 */
function guideKeys() {
	return applyFilters( 'modalKit.guides', [
		'dashboardGuide',
		'editorGuide',
	] );
}

/**
 * Milestones and guides: two switches for the site, and two buttons that act
 * at once for the person using them.
 *
 * @param {Object}                                    props        Props.
 * @param {(status: string, message: string) => void} props.notify Shows a message.
 * @return {Element} Card.
 */
function MilestonesAndGuides( { notify } ) {
	const [ settings, update ] = useSettingsTab( 'dashboard_settings' );
	const { set } = useDispatch( preferencesStore );
	const [ resetting, setResetting ] = useState( false );

	const showAgain = () => {
		guideKeys().forEach( ( key ) => set( 'modal-kit', key, false ) );
		notify(
			'success',
			__(
				'Your guides will show again the next time you open the Dashboard or start a modal.',
				'modal-kit'
			)
		);
	};

	const resetPanels = async () => {
		setResetting( true );

		try {
			await apiFetch( {
				path: '/modal-kit/v1/dashboard/layout',
				method: 'DELETE',
			} );
			notify(
				'success',
				__(
					'Your Dashboard is back to its default panels.',
					'modal-kit'
				)
			);
		} catch ( error ) {
			notify( 'error', error.message );
		}

		setResetting( false );
	};

	return (
		<Section
			id="modal-kit-card-milestones"
			title={ __( 'Milestones and guides', 'modal-kit' ) }
			isNew
		>
			<Row
				label={ __( 'Milestones', 'modal-kit' ) }
				anchor="modal-kit-row-milestones"
			>
				<ToggleControl
					__nextHasNoMarginBottom
					label={ __( 'Celebrate milestones', 'modal-kit' ) }
					help={ __(
						'A short notice on the Dashboard when your first modal goes live, or one passes 1,000 views. Each shows once per person.',
						'modal-kit'
					) }
					checked={ !! settings.milestones }
					onChange={ ( milestones ) => update( { milestones } ) }
				/>
			</Row>
			<Row
				label={ __( 'Guides', 'modal-kit' ) }
				anchor="modal-kit-row-guides"
			>
				<ToggleControl
					__nextHasNoMarginBottom
					label={ __(
						'Show short guides the first time',
						'modal-kit'
					) }
					help={ __(
						'On someone’s first visit to the Dashboard, and the first time they start a modal from a template or blank.',
						'modal-kit'
					) }
					checked={ !! settings.guides }
					onChange={ ( guides ) => update( { guides } ) }
				/>
			</Row>
			<Row
				label={ __( 'Just for you', 'modal-kit' ) }
				anchor="modal-kit-row-guides-reset"
			>
				<div className="modal-kit-row__buttons">
					<Button
						variant="secondary"
						onClick={ showAgain }
						__next40pxDefaultSize
					>
						{ __( 'Show my guides again', 'modal-kit' ) }
					</Button>
					<Button
						variant="secondary"
						onClick={ resetPanels }
						isBusy={ resetting }
						disabled={ resetting }
						accessibleWhenDisabled
						__next40pxDefaultSize
					>
						{ __( 'Reset my Dashboard panels', 'modal-kit' ) }
					</Button>
				</div>
				<Help>
					{ __(
						'These act straight away and change only what you see.',
						'modal-kit'
					) }
				</Help>
			</Row>
		</Section>
	);
}

/**
 * Whether the WordPress Dashboard offers the Modal Kit widget.
 *
 * @return {Element} Card.
 */
function WidgetCard() {
	const [ settings, update ] = useSettingsTab( 'dashboard_settings' );

	return (
		<Section
			id="modal-kit-card-widget"
			title={ __( 'WordPress Dashboard widget', 'modal-kit' ) }
			description={ __(
				'Live modals, times shown this week, the click rate, the top modal and any problems, on the main WordPress Dashboard.',
				'modal-kit'
			) }
			isNew
		>
			<Row
				label={ __( 'Widget', 'modal-kit' ) }
				anchor="modal-kit-row-widget"
			>
				<Choices
					label={ __( 'WordPress Dashboard widget', 'modal-kit' ) }
					name="modal-kit-widget"
					selected={ settings.widget }
					options={ [
						{
							value: 'offer',
							label: __( 'Offer it', 'modal-kit' ),
							help: __(
								'Each person turns it on in the WordPress Dashboard’s Screen Options. It starts off.',
								'modal-kit'
							),
						},
						{
							value: 'off',
							label: __( 'Don’t offer it', 'modal-kit' ),
						},
					] }
					onChange={ ( widget ) => update( { widget } ) }
				/>
			</Row>
		</Section>
	);
}

function UsageCounts( { notify } ) {
	const [ usage, update ] = useSettingsTab( 'usage' );
	const policy = window.modalKitSettings?.usage?.policy ?? '';
	const copyRef = useCopyToClipboard( policy, () =>
		notify( 'success', __( 'Privacy policy text copied.', 'modal-kit' ) )
	);

	return (
		<Section
			id="modal-kit-card-usage"
			title={ __( 'Usage counts', 'modal-kit' ) }
			description={ __(
				'Feeds the Dashboard: times shown, button clicks, quick closes and device. Daily totals per modal only.',
				'modal-kit'
			) }
			isNew
		>
			<Row
				label={ __( 'Counting', 'modal-kit' ) }
				anchor="modal-kit-row-usage-count"
			>
				<ToggleControl
					__nextHasNoMarginBottom
					label={ __( 'Count how modals are used', 'modal-kit' ) }
					help={
						usage.count
							? __(
									'No cookies, IP addresses or anything personal. Counting needs a live site, so static exports aren’t counted.',
									'modal-kit'
								)
							: __(
									'The Dashboard keeps its past numbers but stops adding new ones.',
									'modal-kit'
								)
					}
					checked={ !! usage.count }
					onChange={ ( count ) => update( { count } ) }
				/>
				<ToggleControl
					__nextHasNoMarginBottom
					label={ __(
						'Don’t count logged-in administrators',
						'modal-kit'
					) }
					help={ __(
						'So your own testing doesn’t change the numbers.',
						'modal-kit'
					) }
					checked={ !! usage.excludeAdmins }
					onChange={ ( excludeAdmins ) =>
						update( { excludeAdmins } )
					}
				/>
			</Row>
			<Row
				label={ __( 'Keep counts for', 'modal-kit' ) }
				htmlFor="modal-kit-usage-months"
				anchor="modal-kit-row-usage-months"
			>
				<SelectControl
					__next40pxDefaultSize
					__nextHasNoMarginBottom
					id="modal-kit-usage-months"
					className="regular-text"
					value={ String( usage.months ) }
					options={ [
						{ value: '3', label: __( '3 months', 'modal-kit' ) },
						{ value: '6', label: __( '6 months', 'modal-kit' ) },
						{
							value: '13',
							label: __(
								'13 months (compare year on year)',
								'modal-kit'
							),
						},
						{
							value: '25',
							label: __( '25 months', 'modal-kit' ),
						},
					] }
					onChange={ ( months ) =>
						update( { months: Number( months ) } )
					}
				/>
				<Help>
					{ __(
						'Older daily totals are deleted every night.',
						'modal-kit'
					) }
				</Help>
			</Row>
			<Row
				label={ __( 'Privacy policy', 'modal-kit' ) }
				anchor="modal-kit-row-usage-privacy"
			>
				<blockquote className="modal-kit-quote">{ policy }</blockquote>
				<div>
					<Button variant="secondary" size="compact" ref={ copyRef }>
						{ __( 'Copy text', 'modal-kit' ) }
					</Button>
				</div>
				<Help>
					{ __(
						'Also offered in WordPress’s Settings → Privacy policy guide.',
						'modal-kit'
					) }
				</Help>
			</Row>
		</Section>
	);
}

/**
 * Which checks feed Needs a look, and whether they run every hour.
 */
function ProblemChecks() {
	const [ health, update ] = useSettingsTab( 'health_settings' );
	const checks = window.modalKitSettings?.health?.checks ?? [];
	const enabled = health.checks ?? {};

	return (
		<Section
			id="modal-kit-card-health"
			title={ __( 'Problem checks', 'modal-kit' ) }
			description={ __(
				'What Needs a look on the Dashboard looks for. Nothing changes on the site until someone presses a fix.',
				'modal-kit'
			) }
			isNew
		>
			<Row
				label={ __( 'Schedule', 'modal-kit' ) }
				anchor="modal-kit-row-health-hourly"
			>
				<ToggleControl
					__nextHasNoMarginBottom
					label={ __( 'Check every hour', 'modal-kit' ) }
					help={
						health.hourly
							? __(
									'Broken links are checked once a day. Check now on the Dashboard runs every check straight away.',
									'modal-kit'
								)
							: __(
									'Checks run only when someone presses Check now on the Dashboard.',
									'modal-kit'
								)
					}
					checked={ !! health.hourly }
					onChange={ ( hourly ) => update( { hourly } ) }
				/>
			</Row>
			<Row
				label={ __( 'Look for', 'modal-kit' ) }
				anchor="modal-kit-row-health-checks"
			>
				<fieldset>
					<legend className="screen-reader-text">
						{ __( 'Problem checks', 'modal-kit' ) }
					</legend>
					{ checks.map( ( check ) => (
						<CheckboxControl
							__nextHasNoMarginBottom
							key={ check.id }
							label={ check.label }
							// A check the settings don't list runs.
							checked={ enabled[ check.id ] !== false }
							onChange={ ( on ) =>
								update( {
									checks: { ...enabled, [ check.id ]: on },
								} )
							}
						/>
					) ) }
				</fieldset>
				<Help>
					{ __(
						'Theme restyles buttons is checked when you preview a modal on the site.',
						'modal-kit'
					) }
				</Help>
			</Row>
		</Section>
	);
}

/**
 * Shown instead when another plugin does the counting.
 */
function CountedElsewhere() {
	return (
		<Section
			id="modal-kit-card-usage"
			title={ __( 'Usage counts', 'modal-kit' ) }
			isNew
		>
			<p className="modal-kit-card__note">
				{ __(
					'Another plugin counts how modals are used on this site, so its own settings decide what is counted and for how long.',
					'modal-kit'
				) }
			</p>
		</Section>
	);
}

export default function Dashboard( { notify } ) {
	const own = window.modalKitSettings?.usage?.ownCounter !== false;

	/**
	 * Filters the Usage counts card, for an add-on that does the counting
	 * itself (it switches Modal Kit's counter off with the PHP filter
	 * `modal_kit_usage_counter`) and holds the settings for it.
	 *
	 * @param {Element|null} card Card to show instead, or null.
	 */
	const replacement = own
		? null
		: applyFilters( 'modalKit.settings.usageCard', null );

	let usageCard = <UsageCounts notify={ notify } />;

	if ( ! own ) {
		usageCard = replacement ?? <CountedElsewhere />;
	}

	return (
		<>
			{ usageCard }
			<ProblemChecks />
			<MilestonesAndGuides notify={ notify } />
			<WidgetCard />
		</>
	);
}
