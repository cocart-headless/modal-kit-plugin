/**
 * Which modals to export: all of them, or the ones ticked.
 */
import { __, _n, sprintf } from '@wordpress/i18n';
import apiFetch from '@wordpress/api-fetch';
import {
	Button,
	CheckboxControl,
	RadioControl,
	Spinner,
} from '@wordpress/components';
import { useEffect, useState } from '@wordpress/element';
import { addQueryArgs } from '@wordpress/url';

// Shown before "and N more".
const FIRST = 4;

/**
 * The export request for a choice.
 *
 * @param {boolean}                       withSettings Include settings.
 * @param {{mode: string, ids: number[]}} choice       All, or some.
 * @return {string} REST path.
 */
export function exportPath( withSettings, choice ) {
	return addQueryArgs( '/modal-kit/v1/export', {
		settings: withSettings ? 1 : 0,
		ids: choice.mode === 'some' ? choice.ids : undefined,
	} );
}

/**
 * Whether the choice has something to export.
 *
 * @param {{mode: string, ids: number[]}} choice Choice.
 * @return {boolean} Ready.
 */
export function canExport( choice ) {
	return choice.mode === 'all' || choice.ids.length > 0;
}

/**
 * All modals, or a list to tick.
 *
 * @param {Object}                                         props          Props.
 * @param {number}                                         props.count    Modals on the site.
 * @param {{mode: string, ids: number[]}}                  props.value    Choice.
 * @param {(value: {mode: string, ids: number[]}) => void} props.onChange Change.
 * @return {Element} Fields.
 */
export default function ExportModals( { count, value, onChange } ) {
	const [ modals, setModals ] = useState( null );
	const [ all, setAll ] = useState( false );

	useEffect( () => {
		if ( value.mode !== 'some' || modals ) {
			return;
		}

		apiFetch( {
			path: addQueryArgs( '/wp/v2/mk_modal', {
				per_page: 100,
				status: 'publish,draft,future,private',
				context: 'edit',
				_fields: 'id,title',
			} ),
		} )
			.then( ( items ) =>
				setModals(
					items.map( ( item ) => ( {
						id: item.id,
						title:
							item.title?.raw || __( '(no title)', 'modal-kit' ),
					} ) )
				)
			)
			.catch( () => setModals( [] ) );
	}, [ value.mode, modals ] );

	const toggle = ( id, on ) =>
		onChange( {
			...value,
			ids: on
				? [ ...value.ids, id ]
				: value.ids.filter( ( item ) => item !== id ),
		} );

	const shown = modals && ( all ? modals : modals.slice( 0, FIRST ) );
	const more = modals ? modals.length - FIRST : 0;

	return (
		<div className="modal-kit-export-modals">
			<RadioControl
				label={ __( 'Modals to export', 'modal-kit' ) }
				hideLabelFromVision
				selected={ value.mode }
				options={ [
					{
						value: 'all',
						label: sprintf(
							/* translators: %d: number of modals. */
							_n(
								'All %d modal',
								'All %d modals',
								count,
								'modal-kit'
							),
							count
						),
					},
					{
						value: 'some',
						label: __( 'Choose modals…', 'modal-kit' ),
					},
				] }
				onChange={ ( mode ) => onChange( { ...value, mode } ) }
			/>
			{ value.mode === 'some' && (
				<fieldset className="modal-kit-export-modals__list">
					<legend className="screen-reader-text">
						{ __( 'Modals', 'modal-kit' ) }
					</legend>
					{ ! modals && <Spinner /> }
					{ shown?.map( ( modal ) => (
						<CheckboxControl
							__nextHasNoMarginBottom
							key={ modal.id }
							label={ modal.title }
							checked={ value.ids.includes( modal.id ) }
							onChange={ ( on ) => toggle( modal.id, on ) }
						/>
					) ) }
					{ ! all && more > 0 && (
						<Button variant="link" onClick={ () => setAll( true ) }>
							{ sprintf(
								/* translators: %d: number of modals not listed yet. */
								__( 'and %d more', 'modal-kit' ),
								more
							) }
						</Button>
					) }
				</fieldset>
			) }
		</div>
	);
}
