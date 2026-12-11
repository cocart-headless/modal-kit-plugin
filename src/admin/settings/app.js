/**
 * The Settings page: sections on the left (a select on phones), search
 * ("/"), and a save bar that appears only when something changed
 * (Ctrl/⌘+S saves). Settings go through the Settings API, REST
 * /wp/v2/settings, via core-data; Access's boxes through its own route,
 * saved by the same button.
 */
import { __, _n, sprintf } from '@wordpress/i18n';
import apiFetch from '@wordpress/api-fetch';
import { Button, Notice, SelectControl, Snackbar } from '@wordpress/components';
import { store as coreStore, useEntityRecord } from '@wordpress/core-data';
import { useDispatch, useSelect } from '@wordpress/data';
import {
	Component,
	useCallback,
	useEffect,
	useMemo,
	useRef,
	useState,
} from '@wordpress/element';

import { PauseBanner, usePauseState } from '../pause';
import { AccessContext } from './access-context';
import { accessPayload, countAccessChanges } from './access-model';
import { HighlightContext, Loading } from './components';
import {
	countChanges,
	listOf,
	search,
	searchIndex,
	sectionOptions,
} from './model';
import { getSections } from './sections';

/**
 * The section named in the URL hash, or the first one.
 *
 * @param {Object[]} sections Sections.
 * @return {string} Section name.
 */
function hashSection( sections ) {
	const hash = window.location.hash.replace( '#', '' );

	return sections.some( ( section ) => section.name === hash )
		? hash
		: sections[ 0 ].name;
}

/**
 * Search box with its results list (a combobox).
 *
 * @param {Object}                   props
 * @param {Object[]}                 props.index    Search index.
 * @param {Object[]}                 props.sections Sections, for result labels.
 * @param {(result: Object) => void} props.onGo     Opens a result.
 * @param {{current: ?HTMLElement}}  props.inputRef Ref to the input.
 */
function Search( { index, sections, onGo, inputRef } ) {
	const [ query, setQuery ] = useState( '' );
	const [ active, setActive ] = useState( 0 );
	const results = useMemo( () => search( index, query ), [ index, query ] );
	const open = query.trim().length >= 2;
	const titleOf = ( name ) =>
		sections.find( ( section ) => section.name === name )?.title ?? '';

	const go = ( result ) => {
		setQuery( '' );
		setActive( 0 );
		onGo( result );
	};

	const onKeyDown = ( event ) => {
		if ( event.key === 'ArrowDown' && results.length ) {
			event.preventDefault();
			setActive( ( active + 1 ) % results.length );
		} else if ( event.key === 'ArrowUp' && results.length ) {
			event.preventDefault();
			setActive( ( active - 1 + results.length ) % results.length );
		} else if ( event.key === 'Enter' && results[ active ] ) {
			event.preventDefault();
			go( results[ active ] );
		} else if ( event.key === 'Escape' && query ) {
			event.preventDefault();
			setQuery( '' );
		}
	};

	return (
		<div className="modal-kit-search">
			<label htmlFor="modal-kit-search" className="screen-reader-text">
				{ __( 'Search settings', 'modal-kit' ) }
			</label>
			<input
				id="modal-kit-search"
				ref={ inputRef }
				type="search"
				role="combobox"
				autoComplete="off"
				aria-expanded={ open }
				aria-controls="modal-kit-search-results"
				aria-autocomplete="list"
				aria-activedescendant={
					open && results[ active ]
						? `modal-kit-search-result-${ active }`
						: undefined
				}
				aria-keyshortcuts="/"
				placeholder={ __( 'Search settings', 'modal-kit' ) }
				value={ query }
				onChange={ ( event ) => {
					setQuery( event.target.value );
					setActive( 0 );
				} }
				onKeyDown={ onKeyDown }
			/>
			<kbd className="modal-kit-search__key" aria-hidden="true">
				/
			</kbd>
			{ open && (
				<ul
					className="modal-kit-search__results"
					id="modal-kit-search-results"
					role="listbox"
					aria-label={ __( 'Matching settings', 'modal-kit' ) }
				>
					{ results.map( ( result, position ) => (
						// The input keeps focus; the keyboard works through it.
						// eslint-disable-next-line jsx-a11y/click-events-have-key-events
						<li
							key={ `${ result.section }-${ result.anchor }-${ result.label }` }
							id={ `modal-kit-search-result-${ position }` }
							role="option"
							aria-selected={ position === active }
							className={ position === active ? 'is-active' : '' }
							onMouseDown={ ( event ) => event.preventDefault() }
							onClick={ () => go( result ) }
						>
							<strong>{ result.label }</strong>
							<span>{ titleOf( result.section ) }</span>
						</li>
					) ) }
					{ ! results.length && (
						<li
							className="modal-kit-search__empty"
							role="presentation"
						>
							{ sprintf(
								/* translators: %s: what was typed. */
								__( 'No settings match “%s”.', 'modal-kit' ),
								query.trim()
							) }
						</li>
					) }
				</ul>
			) }
		</div>
	);
}

/**
 * Keeps a rendering error in one section from emptying the whole page, and
 * offers the classic screen instead.
 */
export class Boundary extends Component {
	constructor( props ) {
		super( props );
		this.state = { failed: false };
	}

	static getDerivedStateFromError() {
		return { failed: true };
	}

	render() {
		if ( ! this.state.failed ) {
			return this.props.children;
		}

		return (
			<Notice status="error" isDismissible={ false }>
				{ __(
					'This part of the Settings page couldn’t load.',
					'modal-kit'
				) }{ ' ' }
				<a href={ window.modalKitSettings?.classicUrl }>
					{ __( 'Open the classic Settings page', 'modal-kit' ) }
				</a>
			</Notice>
		);
	}
}

export default function App() {
	const sections = useMemo( () => getSections(), [] );
	const index = useMemo( () => searchIndex( sections ), [ sections ] );
	const [ current, setCurrent ] = useState( () => hashSection( sections ) );
	// Sections opened so far, kept so they don't load again.
	const [ opened, setOpened ] = useState( () => [ hashSection( sections ) ] );

	useEffect( () => {
		setOpened( ( names ) =>
			names.includes( current ) ? names : [ ...names, current ]
		);
	}, [ current ] );
	const [ highlight, setHighlight ] = useState( '' );
	const [ error, setError ] = useState( null );
	const [ snack, setSnack ] = useState( null );
	const searchRef = useRef();
	const {
		record,
		editedRecord,
		isSaving: savingSettings,
	} = useEntityRecord( 'root', 'site' );
	const edits = useSelect(
		( select ) =>
			select( coreStore ).getEntityRecordEdits( 'root', 'site' ) ?? {},
		[]
	);
	const { saveEditedEntityRecord, editEntityRecord } =
		useDispatch( coreStore );
	const data = window.modalKitSettings ?? {};
	const [ pause, setPause ] = usePauseState( data.pause );

	// Access's boxes: as saved, and as edited.
	const [ accessSaved, setAccessSaved ] = useState(
		data.access?.roles ?? []
	);
	const [ accessRoles, setAccessRoles ] = useState(
		data.access?.roles ?? []
	);
	const [ enforced, setEnforced ] = useState( !! data.access?.enforced );
	const [ savingAccess, setSavingAccess ] = useState( false );
	const accessChanges = useMemo(
		() => countAccessChanges( accessSaved, accessRoles ),
		[ accessSaved, accessRoles ]
	);
	const access = useMemo(
		() => ( { roles: accessRoles, setRoles: setAccessRoles, enforced } ),
		[ accessRoles, enforced ]
	);
	const isSaving = savingSettings || savingAccess;

	// Unsaved changes, per option, and which sections they're in.
	const changes = useMemo(
		() =>
			Object.keys( edits )
				.map( ( key ) => ( {
					key,
					count: countChanges(
						key,
						record?.[ key ],
						editedRecord?.[ key ]
					),
				} ) )
				.filter( ( change ) => change.count > 0 ),
		[ edits, record, editedRecord ]
	);
	const total =
		changes.reduce( ( sum, change ) => sum + change.count, 0 ) +
		accessChanges;
	const changedSections = sections.filter(
		( section ) =>
			( section.name === 'access' && accessChanges > 0 ) ||
			changes.some( ( change ) =>
				sectionOptions( section ).includes( change.key )
			)
	);
	const settingsDirty = Object.keys( edits ).length > 0;
	const dirty = settingsDirty || accessChanges > 0;

	const notify = useCallback( ( status, message ) => {
		if ( status === 'error' ) {
			setSnack( null );
			setError( message );
		} else {
			setError( null );
			setSnack( { message, id: Date.now() } );
		}
	}, [] );

	const save = useCallback( async () => {
		try {
			if ( settingsDirty ) {
				await saveEditedEntityRecord( 'root', 'site', undefined, {
					throwOnError: true,
				} );
			}

			if ( accessChanges > 0 ) {
				setSavingAccess( true );
				try {
					const state = await apiFetch( {
						path: '/modal-kit/v1/access',
						method: 'POST',
						data: { roles: accessPayload( accessRoles ) },
					} );
					setAccessSaved( state.roles );
					setAccessRoles( state.roles );
					setEnforced( !! state.enforced );
				} finally {
					setSavingAccess( false );
				}
			}

			notify( 'success', __( 'Settings saved.', 'modal-kit' ) );
		} catch ( failure ) {
			notify(
				'error',
				failure?.message ||
					__( 'Couldn’t save the settings.', 'modal-kit' )
			);
		}
	}, [
		settingsDirty,
		accessChanges,
		accessRoles,
		saveEditedEntityRecord,
		notify,
	] );

	// Putting each edited option back to its saved value clears the edit.
	const discard = () => {
		editEntityRecord(
			'root',
			'site',
			undefined,
			Object.fromEntries(
				Object.keys( edits ).map( ( key ) => [ key, record?.[ key ] ] )
			)
		);
		setAccessRoles( accessSaved );
		setError( null );
	};

	useEffect( () => {
		const onHash = () => {
			setCurrent( hashSection( sections ) );
			// A message is about the section it came from.
			setError( null );
			setSnack( null );
		};
		window.addEventListener( 'hashchange', onHash );
		return () => window.removeEventListener( 'hashchange', onHash );
	}, [ sections ] );

	// Ctrl/⌘+S saves; "/" goes to search unless someone is typing.
	useEffect( () => {
		const onKey = ( event ) => {
			if (
				( event.metaKey || event.ctrlKey ) &&
				event.key.toLowerCase() === 's'
			) {
				event.preventDefault();
				if ( dirty && ! isSaving ) {
					save();
				}
				return;
			}

			const target = event.target;
			const typing =
				target?.isContentEditable ||
				/^(input|textarea|select)$/i.test( target?.tagName ?? '' );

			if (
				event.key === '/' &&
				! typing &&
				! event.metaKey &&
				! event.ctrlKey
			) {
				event.preventDefault();
				searchRef.current?.focus();
			}
		};
		window.addEventListener( 'keydown', onKey );
		return () => window.removeEventListener( 'keydown', onKey );
	}, [ dirty, isSaving, save ] );

	// Leaving with unsaved changes asks first.
	useEffect( () => {
		if ( ! dirty ) {
			return;
		}

		const onLeave = ( event ) => {
			event.preventDefault();
			event.returnValue = '';
		};
		window.addEventListener( 'beforeunload', onLeave );
		return () => window.removeEventListener( 'beforeunload', onLeave );
	}, [ dirty ] );

	// After a search: show the row, focus its first control, then let the
	// highlight fade.
	useEffect( () => {
		if ( ! highlight ) {
			return;
		}

		// The row may appear a few frames later, for example inside a
		// disclosure the section opens for it.
		let frame;
		const until = window.performance.now() + 2000;
		const show = () => {
			const row = document.getElementById( highlight );
			const control = row?.querySelector(
				'input:not([type=hidden]), select, textarea, button, a[href]'
			);

			// Only once it shows: a hidden control can't take focus.
			if ( row && control && control.getClientRects().length > 0 ) {
				row.scrollIntoView( { block: 'center' } );
				control.focus( { preventScroll: true } );
			} else if ( window.performance.now() < until ) {
				frame = window.requestAnimationFrame( show );
			} else {
				row?.scrollIntoView( { block: 'center' } );
			}
		};
		frame = window.requestAnimationFrame( show );
		const timer = window.setTimeout( () => setHighlight( '' ), 2400 );

		return () => {
			window.cancelAnimationFrame( frame );
			window.clearTimeout( timer );
		};
	}, [ highlight, current ] );

	const goTo = ( name ) => {
		if ( name !== current ) {
			window.location.hash = name;
		}
	};

	const onSearch = ( result ) => {
		goTo( result.section );
		setCurrent( result.section );
		setHighlight( result.anchor );

		if ( ! result.anchor ) {
			document.getElementById( 'modal-kit-section' )?.focus();
		}
	};

	// Edits made before the settings load would be lost.
	const active =
		sections.find( ( section ) => section.name === current ) ??
		sections[ 0 ];
	const where = changedSections.map( ( section ) => section.title );

	return (
		<AccessContext.Provider value={ access }>
			<HighlightContext.Provider value={ highlight }>
				<div className="modal-kit-settings__header">
					<div>
						<h1>{ __( 'Settings', 'modal-kit' ) }</h1>
						<p className="modal-kit-settings__status">
							<span>
								{ sprintf(
									/* translators: %s: version number. */
									__( 'Modal Kit %s', 'modal-kit' ),
									data.version ?? ''
								) }
							</span>
							{ ' · ' }
							{ dirty ? (
								<strong>
									{ sprintf(
										/* translators: %d: number of unsaved changes. */
										_n(
											'%d unsaved change',
											'%d unsaved changes',
											total || 1,
											'modal-kit'
										),
										total || 1
									) }
								</strong>
							) : (
								__( 'All changes saved', 'modal-kit' )
							) }
						</p>
					</div>
					<Search
						index={ index }
						sections={ sections }
						onGo={ onSearch }
						inputRef={ searchRef }
					/>
				</div>

				<PauseBanner state={ pause } onChange={ setPause } />

				<div className="modal-kit-settings__layout">
					<nav
						className="modal-kit-settings__nav"
						aria-label={ __( 'Settings sections', 'modal-kit' ) }
					>
						<div className="modal-kit-settings__nav-select">
							<SelectControl
								__next40pxDefaultSize
								__nextHasNoMarginBottom
								label={ __( 'Section', 'modal-kit' ) }
								value={ active.name }
								options={ sections.map( ( section ) => ( {
									value: section.name,
									label: changedSections.includes( section )
										? sprintf(
												/* translators: %s: section name. */
												__(
													'%s (unsaved)',
													'modal-kit'
												),
												section.title
											)
										: section.title,
								} ) ) }
								onChange={ goTo }
							/>
						</div>
						<ul>
							{ sections.map( ( section ) => (
								<li key={ section.name }>
									<a
										href={ `#${ section.name }` }
										className={
											section.name === active.name
												? 'is-active'
												: undefined
										}
										aria-current={
											section.name === active.name
												? 'page'
												: undefined
										}
									>
										<span className="modal-kit-settings__nav-title">
											{ section.title }
											{ section.isNew && (
												<span className="modal-kit-new">
													{ __( 'New', 'modal-kit' ) }
												</span>
											) }
											{ changedSections.includes(
												section
											) && (
												<span
													className="modal-kit-settings__dot"
													role="img"
													aria-label={ __(
														'Unsaved changes',
														'modal-kit'
													) }
												/>
											) }
										</span>
										{ section.hint && (
											<span className="modal-kit-settings__nav-hint">
												{ section.hint }
											</span>
										) }
									</a>
								</li>
							) ) }
						</ul>
					</nav>

					<div
						className={ `modal-kit-settings__content is-${ active.name }` }
						id="modal-kit-section"
						tabIndex={ -1 }
						aria-label={ active.title }
					>
						{ error && (
							<Notice
								status="error"
								onRemove={ () => setError( null ) }
								className="modal-kit-settings__notice"
							>
								{ error }
							</Notice>
						) }
						{ /* Edits made before the settings load would be lost. */ }
						{ ! record && <Loading /> }
						{ record &&
							sections
								.filter(
									( section ) =>
										section.name === active.name ||
										opened.includes( section.name )
								)
								.map( ( section ) => {
									const View = section.Component;

									// A section opened once stays, hidden, so
									// coming back doesn't load it again.
									return (
										<div
											key={ section.name }
											className="modal-kit-settings__section"
											hidden={
												section.name !== active.name
											}
										>
											<Boundary>
												{ section.legacy ? (
													<div className="modal-kit-card modal-kit-card--legacy">
														<View
															notify={ notify }
														/>
													</div>
												) : (
													<View notify={ notify } />
												) }
											</Boundary>
										</div>
									);
								} ) }
					</div>
				</div>

				<div className="modal-kit-settings__bottom">
					<div className="modal-kit-snackbar">
						{ snack && (
							<Snackbar
								key={ snack.id }
								className="modal-kit-settings__notice"
								onRemove={ () => setSnack( null ) }
							>
								{ snack.message }
							</Snackbar>
						) }
					</div>
					{ dirty && (
						<div
							className="modal-kit-savebar"
							role="region"
							aria-label={ __( 'Unsaved changes', 'modal-kit' ) }
						>
							<p>
								<strong>
									{ sprintf(
										/* translators: %d: number of unsaved changes. */
										_n(
											'%d unsaved change',
											'%d unsaved changes',
											total || 1,
											'modal-kit'
										),
										total || 1
									) }
								</strong>
								{ where.length > 0 && (
									<span>
										{ ' ' }
										{ sprintf(
											/* translators: %s: list of section names. */
											__( 'in %s', 'modal-kit' ),
											listOf( where )
										) }
									</span>
								) }
							</p>
							<div className="modal-kit-savebar__actions">
								<Button
									variant="tertiary"
									onClick={ discard }
									disabled={ isSaving }
									accessibleWhenDisabled
									__next40pxDefaultSize
								>
									{ __( 'Discard', 'modal-kit' ) }
								</Button>
								<Button
									variant="primary"
									onClick={ save }
									isBusy={ isSaving }
									disabled={ isSaving }
									accessibleWhenDisabled
									aria-keyshortcuts="Control+S Meta+S"
									__next40pxDefaultSize
								>
									{ isSaving
										? __( 'Saving…', 'modal-kit' )
										: __( 'Save changes', 'modal-kit' ) }
								</Button>
							</div>
						</div>
					) }
				</div>
			</HighlightContext.Provider>
		</AccessContext.Provider>
	);
}
