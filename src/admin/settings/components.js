/**
 * Shared pieces of the Settings screen: cards, label and control rows, and
 * the hook that reads and edits one settings option through core-data.
 *
 * Add-ons import these too and bundle their own copy, so nothing here may
 * depend on being inside the app: the highlight context has a default.
 */
import { useEntityRecord } from '@wordpress/core-data';
import { createContext, useContext } from '@wordpress/element';
import { __ } from '@wordpress/i18n';

import schema from '../../../schema/settings.json';
import { Skeleton } from '../components/loading';

/**
 * The search anchor of the row to highlight, set by the app after a search.
 */
export const HighlightContext = createContext( '' );

/**
 * Reads and edits one tab's option (e.g. modal_kit_general).
 *
 * @param {string} tab Tab name.
 * @return {[Object, (changes: Object) => void]} Value with defaults, and an updater.
 */
export function useSettingsTab( tab ) {
	const { editedRecord, edit } = useEntityRecord( 'root', 'site' );
	const key = `modal_kit_${ tab }`;
	const value = {
		...schema[ tab ].default,
		...( editedRecord?.[ key ] ?? {} ),
	};

	return [
		value,
		( changes ) => edit( { [ key ]: { ...value, ...changes } } ),
	];
}

/**
 * The "New in 1.1.0" label on a card or row.
 *
 * @param {Object} props         Props.
 * @param {string} [props.label] Text.
 * @return {Element} Label.
 */
export function NewBadge( { label } ) {
	return (
		<span className="modal-kit-new">
			{ label ?? __( 'New in 1.1.0', 'modal-kit' ) }
		</span>
	);
}

/**
 * A label and its controls, side by side (stacked on phones).
 *
 * @param {Object}  props           Props.
 * @param {string}  props.label     Row label.
 * @param {string}  [props.htmlFor] Id of the main field, so the label names it.
 * @param {string}  [props.anchor]  Search anchor: the row's id.
 * @param {boolean} [props.isNew]   Shows the "New in 1.1.0" label.
 * @param {Element} props.children  Fields.
 * @return {Element} Row.
 */
export function Row( { label, htmlFor, anchor, isNew, children } ) {
	const highlight = useContext( HighlightContext );

	return (
		<div
			className={ `modal-kit-row${
				anchor && anchor === highlight ? ' is-highlight' : ''
			}` }
			id={ anchor || undefined }
		>
			<div className="modal-kit-row__label">
				{ htmlFor ? (
					<label htmlFor={ htmlFor }>{ label }</label>
				) : (
					<span>{ label }</span>
				) }
				{ isNew && <NewBadge /> }
			</div>
			<div className="modal-kit-row__control">{ children }</div>
		</div>
	);
}

/**
 * A card: a heading, an optional description and actions, then rows.
 *
 * @param {Object}  props               Props.
 * @param {string}  [props.title]       Card heading.
 * @param {string}  [props.description] Text under the heading.
 * @param {Element} [props.actions]     Buttons at the end of the heading.
 * @param {string}  [props.id]          Id, so the heading labels the card.
 * @param {string}  [props.tone]        danger: a red edge.
 * @param {boolean} [props.isNew]       Shows the "New in 1.1.0" label.
 * @param {Element} props.children      Rows.
 * @return {Element} Card.
 */
export function Section( {
	title,
	description,
	actions,
	id,
	tone,
	isNew,
	children,
} ) {
	const headingId = id ? `${ id }-title` : undefined;

	return (
		<section
			className={ `modal-kit-card${ tone ? ` modal-kit-card--${ tone }` : '' }` }
			id={ id }
			aria-labelledby={ title && headingId ? headingId : undefined }
		>
			{ ( title || actions ) && (
				<header className="modal-kit-card__head">
					<div>
						{ title && (
							<h2 id={ headingId }>
								{ title }
								{ isNew && <NewBadge /> }
							</h2>
						) }
						{ description && (
							<p className="modal-kit-card__description">
								{ description }
							</p>
						) }
					</div>
					{ actions && (
						<div className="modal-kit-card__actions">
							{ actions }
						</div>
					) }
				</header>
			) }
			<div className="modal-kit-card__body">{ children }</div>
		</section>
	);
}

/**
 * Radio buttons, each with optional help and a "Recommended" tag.
 *
 * @param {Object}                  props          Props.
 * @param {string}                  props.label    Group name for screen readers.
 * @param {string}                  props.name     Input name.
 * @param {string}                  props.selected Chosen value.
 * @param {Object[]}                props.options  { value, label, help, recommended }.
 * @param {(value: string) => void} props.onChange Receives the chosen value.
 * @return {Element} Radio group.
 */
export function Choices( { label, name, selected, options, onChange } ) {
	return (
		<fieldset className="modal-kit-choices">
			<legend className="screen-reader-text">{ label }</legend>
			{ options.map( ( option ) => {
				const id = `${ name }-${ option.value }`;

				return (
					<div className="modal-kit-choice" key={ option.value }>
						<input
							type="radio"
							id={ id }
							name={ name }
							value={ option.value }
							checked={ selected === option.value }
							aria-describedby={
								option.help ? `${ id }-help` : undefined
							}
							onChange={ () => onChange( option.value ) }
						/>
						<div>
							<label htmlFor={ id }>
								{ option.label }
								{ option.recommended && (
									<span className="modal-kit-tag">
										{ __( 'Recommended', 'modal-kit' ) }
									</span>
								) }
							</label>
							{ option.help && (
								<p
									className="description"
									id={ `${ id }-help` }
								>
									{ option.help }
								</p>
							) }
						</div>
					</div>
				);
			} ) }
		</fieldset>
	);
}

/**
 * Help text under a field.
 *
 * @param {Object}  props          Props.
 * @param {Element} props.children Text.
 * @return {Element} Description.
 */
export function Help( { children } ) {
	return <p className="description">{ children }</p>;
}

/**
 * Whether the person can manage the whole site. People who can only change
 * Modal Kit's settings don't get Updates, moving modals between sites, the
 * setup wizard or the uninstall switch.
 *
 * @return {boolean} Can manage the site.
 */
export function isAdmin() {
	return window.modalKitSettings?.canAdmin !== false;
}

/**
 * A placeholder card while a section loads: the shape of a heading and
 * three rows, shimmering (still under reduced motion).
 *
 * @return {Element} Card.
 */
export function Loading() {
	return (
		<div className="modal-kit-card modal-kit-settings__loading" aria-busy>
			<span className="screen-reader-text">
				{ __( 'Loading…', 'modal-kit' ) }
			</span>
			<Skeleton variant="label" width="30%" />
			{ [ 0, 1, 2 ].map( ( row ) => (
				<div className="modal-kit-settings__loading-row" key={ row }>
					<Skeleton variant="label" width="60%" />
					<Skeleton variant="block" />
				</div>
			) ) }
		</div>
	);
}
