/**
 * The Dashboard app. The page frame (title, Add New Modal) comes from PHP;
 * this renders the date range, Screen Options, and the panels, each of
 * which loads its own data. The layout is saved per person.
 */
import { speak } from '@wordpress/a11y';
import apiFetch from '@wordpress/api-fetch';
import {
	Button,
	CheckboxControl,
	DropdownMenu,
	MenuGroup,
	MenuItem,
	Modal,
	Notice,
	SelectControl,
	Spinner,
	ToggleControl,
} from '@wordpress/components';
import {
	createPortal,
	useCallback,
	useEffect,
	useMemo,
	useRef,
	useState,
} from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';
import { chevronDown, chevronUp, moreVertical } from '@wordpress/icons';

import { useRestData } from '../components/loading';
import { PauseBanner, PauseToggle, usePauseState } from '../pause';
import { rangeLabel } from './format';
import {
	arrange,
	chosenTiles,
	inColumn,
	move,
	placeBefore,
	positionOf,
	setVisible,
	toggleTile,
	toLayout,
} from './model';
import { Checklist, NoNumbers, Starters } from './panels/first-run';
import { isAvailable, registeredPanels } from './panels';
import { ProColumns } from './panels/pro';
import SetupPanel, { ProBadge } from './panels/setup';
import { registeredTiles } from './tiles';
import DashboardGuide from './guide';
import Milestone from './milestone';

const FOREVER = 4102444800; // 2100-01-01.
const DAY = 24 * 60 * 60;

/**
 * The column's name, for announcements.
 *
 * @param {string} column main or side.
 * @return {string} Name.
 */
function columnName( column ) {
	return column === 'side'
		? __( 'side column', 'modal-kit' )
		: __( 'main column', 'modal-kit' );
}

/**
 * Announces once when a resource first loads or fails.
 *
 * @param {Object} resource From useRestData.
 * @param {string} loaded   Message when it loads.
 * @param {string} failed   Message when it fails.
 */
function useAnnounce( resource, loaded, failed ) {
	const said = useRef( false );

	useEffect( () => {
		if ( said.current ) {
			return;
		}

		if ( resource.data !== undefined ) {
			said.current = true;
			speak( loaded );
		} else if ( resource.error ) {
			said.current = true;
			speak( failed, 'assertive' );
		}
	}, [ resource.data, resource.error, loaded, failed ] );
}

/**
 * A panel: its header (with the move controls while arranging) and body.
 *
 * @param {Object}                                 props           Props.
 * @param {Object}                                 props.panel     Panel (from arrange()).
 * @param {Object}                                 props.context   Dashboard context.
 * @param {boolean}                                props.arranging Whether panels are being moved.
 * @param {Object}                                 props.position  { position, count, column }.
 * @param {(by: number) => void}                   props.onMove    Moves it by -1 or 1.
 * @param {() => void}                             props.onColumn  Moves it to the other column.
 * @param {() => void}                             props.onHide    Hides it.
 * @param {(event: DragEvent, id: string) => void} props.onDrag    Drag start (event, id).
 * @param {() => void}                             props.onDragEnd Drag end.
 * @param {boolean}                                props.dragging  Whether it's being dragged.
 * @return {Element} Panel.
 */
function PanelFrame( {
	panel,
	context,
	arranging,
	position,
	onMove,
	onColumn,
	onHide,
	onDrag,
	onDragEnd,
	dragging,
} ) {
	const Render = panel.render;
	const Actions = panel.Actions;
	const titleId = `modal-kit-panel-${ panel.id }-title`;
	const showHeader = ! panel.bare || arranging;

	return (
		<section
			id={ `modal-kit-panel-${ panel.id }` }
			className={ [
				'modal-kit-panel',
				`is-${ panel.id }`,
				panel.bare && ! arranging ? 'is-bare' : '',
				arranging ? 'is-arranging' : '',
				dragging ? 'is-dragging' : '',
			]
				.filter( Boolean )
				.join( ' ' ) }
			aria-labelledby={ showHeader ? titleId : undefined }
			aria-label={ showHeader ? undefined : panel.title }
			data-panel={ panel.id }
		>
			{ showHeader && (
				<div
					className="modal-kit-panel__header"
					draggable={ arranging || undefined }
					onDragStart={
						arranging
							? ( event ) => onDrag( event, panel.id )
							: undefined
					}
					onDragEnd={ arranging ? onDragEnd : undefined }
				>
					{ arranging && (
						<span
							className="modal-kit-panel__handle"
							aria-hidden="true"
						>
							⋮⋮
						</span>
					) }
					<h2 className="modal-kit-panel__title" id={ titleId }>
						{ panel.title }
					</h2>
					<div className="modal-kit-panel__actions">
						{ ! arranging && Actions && (
							<Actions context={ context } />
						) }
						{ arranging && (
							<>
								<Button
									icon={ chevronUp }
									size="small"
									data-move="up"
									label={ sprintf(
										/* translators: %s: panel title. */
										__( 'Move %s up', 'modal-kit' ),
										panel.title
									) }
									accessibleWhenDisabled
									disabled={ position.position <= 1 }
									onClick={ () => onMove( -1 ) }
								/>
								<Button
									icon={ chevronDown }
									size="small"
									data-move="down"
									label={ sprintf(
										/* translators: %s: panel title. */
										__( 'Move %s down', 'modal-kit' ),
										panel.title
									) }
									accessibleWhenDisabled
									disabled={
										position.position >= position.count
									}
									onClick={ () => onMove( 1 ) }
								/>
								<DropdownMenu
									icon={ moreVertical }
									label={ sprintf(
										/* translators: %s: panel title. */
										__(
											'More options for %s',
											'modal-kit'
										),
										panel.title
									) }
									toggleProps={ { size: 'small' } }
								>
									{ ( { onClose } ) => (
										<MenuGroup>
											<MenuItem
												onClick={ () => {
													onColumn();
													onClose();
												} }
											>
												{ position.column === 'side'
													? __(
															'Move to the main column',
															'modal-kit'
														)
													: __(
															'Move to the side column',
															'modal-kit'
														) }
											</MenuItem>
											<MenuItem
												onClick={ () => {
													onHide();
													onClose();
												} }
											>
												{ __(
													'Hide this panel',
													'modal-kit'
												) }
											</MenuItem>
										</MenuGroup>
									) }
								</DropdownMenu>
							</>
						) }
					</div>
				</div>
			) }
			<div className="modal-kit-panel__body">
				<Render context={ context } />
			</div>
		</section>
	);
}

/**
 * The options for panels and tiles, in Screen Options or the Customise
 * sheet on phones.
 *
 * @param {Object}                                props             Props.
 * @param {Object}                                props.context     Dashboard context.
 * @param {Object[]}                              props.arranged    Panels from arrange().
 * @param {Object[]}                              props.allTiles    Registered tiles.
 * @param {string[]}                              props.chosen      Chosen tile ids.
 * @param {(next: Object[], id?: string) => void} props.onPanels    New arrangement.
 * @param {(next: string[]) => void}              props.onTiles     New tile choice.
 * @param {() => void}                            props.onReset     Back to the default.
 * @param {() => void}                            [props.onArrange] Starts moving panels on the page.
 * @param {boolean}                               [props.asSheet]   Switches and move buttons (phones).
 * @return {Element} Options.
 */
function LayoutOptions( {
	context,
	arranged,
	allTiles,
	chosen,
	onPanels,
	onTiles,
	onReset,
	onArrange,
	asSheet,
} ) {
	const { data } = context;
	const max = data.maxTiles;
	const items = data.proListings.find(
		( listing ) => listing.key === 'dashboard-items'
	);
	const panels = arranged.filter( ( panel ) =>
		isAvailable( panel, context )
	);
	const Control = asSheet ? ToggleControl : CheckboxControl;

	return (
		<div
			className={ `modal-kit-layout-options${ asSheet ? ' is-sheet' : '' }` }
		>
			<fieldset className="modal-kit-layout-options__group">
				<legend>{ __( 'Panels', 'modal-kit' ) }</legend>
				<p>
					{ asSheet
						? __( 'Show, hide and move panels.', 'modal-kit' )
						: __( 'Show, hide and drag to reorder.', 'modal-kit' ) }
				</p>
				<ul className="modal-kit-layout-options__list">
					{ panels.map( ( panel ) => {
						const position = positionOf( arranged, panel.id );

						return (
							<li key={ panel.id }>
								<Control
									__nextHasNoMarginBottom
									label={ panel.title }
									checked={ panel.visible }
									onChange={ ( visible ) =>
										onPanels(
											setVisible(
												arranged,
												panel.id,
												visible
											)
										)
									}
								/>
								{ asSheet &&
									panel.visible &&
									panel.column !== 'top' && (
										<span className="modal-kit-layout-options__move">
											<Button
												icon={ chevronUp }
												label={ sprintf(
													/* translators: %s: panel title. */
													__(
														'Move %s up',
														'modal-kit'
													),
													panel.title
												) }
												accessibleWhenDisabled
												disabled={
													position.position <= 1
												}
												onClick={ () =>
													onPanels(
														move(
															arranged,
															panel.id,
															-1
														),
														panel.id
													)
												}
											/>
											<Button
												icon={ chevronDown }
												label={ sprintf(
													/* translators: %s: panel title. */
													__(
														'Move %s down',
														'modal-kit'
													),
													panel.title
												) }
												accessibleWhenDisabled
												disabled={
													position.position >=
													position.count
												}
												onClick={ () =>
													onPanels(
														move(
															arranged,
															panel.id,
															1
														),
														panel.id
													)
												}
											/>
										</span>
									) }
							</li>
						);
					} ) }
				</ul>
				{ items?.panels?.length > 0 && (
					<LockedList
						title={ __( 'With Pro', 'modal-kit' ) }
						names={ items.panels }
					/>
				) }
				{ ! asSheet && onArrange && (
					<Button variant="secondary" onClick={ onArrange }>
						{ __( 'Move panels on the page', 'modal-kit' ) }
					</Button>
				) }
			</fieldset>
			<fieldset className="modal-kit-layout-options__group">
				<legend>{ __( 'Summary tiles', 'modal-kit' ) }</legend>
				<p>
					{ sprintf(
						/* translators: %d: most tiles. */
						__(
							'Pick up to %d numbers for the top row.',
							'modal-kit'
						),
						max
					) }
				</p>
				<ul className="modal-kit-layout-options__list">
					{ allTiles.map( ( tile ) => {
						const on = chosen.includes( tile.id );

						return (
							<li key={ tile.id }>
								<Control
									__nextHasNoMarginBottom
									label={ tile.label }
									checked={ on }
									disabled={ ! on && chosen.length >= max }
									onChange={ ( checked ) =>
										onTiles(
											toggleTile(
												allTiles,
												chosen,
												tile.id,
												checked,
												max
											)
										)
									}
								/>
							</li>
						);
					} ) }
				</ul>
				{ items?.tiles?.length > 0 && (
					<LockedList
						title={ __( 'With Pro', 'modal-kit' ) }
						names={ items.tiles }
					/>
				) }
			</fieldset>
			<div className="modal-kit-layout-options__foot">
				<p>
					{ items
						? __(
								'Pro items are listed so you know they exist. Turning on Pro adds them here. They disappear when Pro tips are turned off in Settings → Pro.',
								'modal-kit'
							)
						: __(
								'Saved for you only. Each person can set up their own Dashboard.',
								'modal-kit'
							) }
				</p>
				<Button variant="link" onClick={ onReset }>
					{ __( 'Reset to default', 'modal-kit' ) }
				</Button>
			</div>
		</div>
	);
}

/**
 * Pro's panels or tiles, listed but locked.
 *
 * @param {Object}   props       Props.
 * @param {string}   props.title Heading.
 * @param {string[]} props.names Names.
 * @return {Element} List.
 */
function LockedList( { title, names } ) {
	return (
		<div className="modal-kit-layout-options__locked">
			<p>{ title }</p>
			<ul className="modal-kit-layout-options__list">
				{ names.map( ( name ) => (
					<li key={ name }>
						<CheckboxControl
							__nextHasNoMarginBottom
							label={
								<>
									{ name } <ProBadge />
								</>
							}
							checked={ false }
							disabled
							onChange={ () => {} }
						/>
					</li>
				) ) }
			</ul>
		</div>
	);
}

/**
 * The Dashboard.
 *
 * @return {Element} App.
 */
export default function App() {
	const data = window.modalKitDashboard;
	const [ layout, setLayout ] = useState( () =>
		Array.isArray( data.layout ) ? {} : ( data.layout ?? {} )
	);
	const [ range, setRange ] = useState( '30d' );
	const [ dismissed, setDismissed ] = useState( () => ( {
		...( data.dismissed ?? {} ),
	} ) );
	const [ arranging, setArranging ] = useState( false );
	const [ dragging, setDragging ] = useState( null );
	const [ dropAt, setDropAt ] = useState( null );
	const [ saveError, setSaveError ] = useState( false );
	const [ sheetOpen, setSheetOpen ] = useState( false );
	const [ pause, setPause ] = usePauseState( data.pause );
	const focusAfter = useRef( null );

	const firstRun = ! data.hasModals;
	const numbers = ! firstRun;
	const query = `range=${ range }`;
	const summary = useRestData(
		numbers ? `/modal-kit/v1/dashboard/summary?${ query }` : null
	);
	const modals = useRestData(
		numbers ? `/modal-kit/v1/dashboard/modals?${ query }` : null
	);

	useAnnounce(
		summary,
		__( 'Summary tiles loaded.', 'modal-kit' ),
		__( 'Couldn’t load the summary tiles.', 'modal-kit' )
	);
	useAnnounce(
		modals,
		__( 'Your modals loaded.', 'modal-kit' ),
		__( 'Couldn’t load your modals.', 'modal-kit' )
	);

	const dismiss = useCallback( ( key, permanent = false ) => {
		setDismissed( ( current ) => {
			const next = {
				...current,
				[ key ]: permanent
					? FOREVER
					: Math.floor( Date.now() / 1000 ) + 30 * DAY,
			};

			apiFetch( {
				path: '/wp/v2/users/me',
				method: 'POST',
				data: { meta: { modal_kit_dismissed: next } },
			} ).catch( () => {} );

			return next;
		} );
	}, [] );

	const base = { data, dismissed, dismiss, range, pause };
	const panels = useMemo(
		() => registeredPanels( base ),
		// Registered once; add-ons register before the app starts.
		[] // eslint-disable-line react-hooks/exhaustive-deps
	);
	const allTiles = useMemo(
		() => registeredTiles( { isProActive: data.isProActive } ),
		[ data.isProActive ]
	);
	const arranged = useMemo(
		() => arrange( panels, layout ),
		[ panels, layout ]
	);
	const chosen = chosenTiles( allTiles, layout, data.tiles, data.maxTiles );
	const tiles = chosen.map( ( id ) =>
		allTiles.find( ( tile ) => tile.id === id )
	);

	// These panels load only while they're shown.
	const shows = ( id ) =>
		numbers &&
		arranged.some( ( panel ) => panel.id === id && panel.visible );
	const health = useRestData(
		shows( 'needs-look' ) || shows( 'coming-up' )
			? '/modal-kit/v1/health'
			: null
	);
	const schedule = useRestData(
		shows( 'coming-up' ) ? '/modal-kit/v1/dashboard/schedule' : null
	);
	const seen = useRestData(
		shows( 'devices' ) ? `/modal-kit/v1/dashboard/devices?${ query }` : null
	);
	const context = {
		...base,
		summary,
		modals,
		tiles,
		health,
		schedule,
		seen,
	};

	// Saves go one after another, so a quick second change can't be
	// overwritten by the first one arriving late.
	const saving = useRef( Promise.resolve() );

	const save = useCallback( ( next ) => {
		setLayout( next );
		setSaveError( false );
		saving.current = saving.current.then( () =>
			apiFetch( {
				path: '/modal-kit/v1/dashboard/layout',
				method: 'POST',
				data: { layout: next },
			} ).catch( () => {
				setSaveError( true );
				speak(
					__( 'Your layout couldn’t be saved.', 'modal-kit' ),
					'assertive'
				);
			} )
		);
	}, [] );

	const savePanels = ( next, announceId ) => {
		save( toLayout( next, layout ) );

		if ( announceId ) {
			const panel = next.find( ( item ) => item.id === announceId );
			const where = positionOf( next, announceId );

			speak(
				sprintf(
					/* translators: 1: panel title, 2: position, 3: number of panels, 4: column name. */
					__(
						'%1$s moved to position %2$d of %3$d in the %4$s.',
						'modal-kit'
					),
					panel?.title ?? '',
					where.position,
					where.count,
					columnName( where.column )
				)
			);
		}
	};

	const moveBy = ( id, by ) => {
		const next = move( arranged, id, by );

		if ( next !== arranged ) {
			focusAfter.current = { id, dir: by < 0 ? 'up' : 'down' };
			savePanels( next, id );
		}
	};

	// After a move, focus the same button on the panel's new place.
	useEffect( () => {
		const target = focusAfter.current;

		if ( ! target ) {
			return;
		}

		focusAfter.current = null;
		const panel = document.getElementById(
			`modal-kit-panel-${ target.id }`
		);
		const button =
			panel?.querySelector(
				`[data-move="${ target.dir }"]:not([aria-disabled="true"])`
			) ??
			panel?.querySelector( '[data-move]:not([aria-disabled="true"])' );

		button?.focus();
	}, [ arranged ] );

	const startArranging = () => {
		const toggle = document.getElementById( 'show-settings-link' );

		if ( toggle?.getAttribute( 'aria-expanded' ) === 'true' ) {
			toggle.click();
		}

		setArranging( true );
		speak(
			__(
				'Moving panels. Use the Move up and Move down buttons on each panel, or drag a panel by its header.',
				'modal-kit'
			)
		);
	};

	const reset = () => {
		const next = {};

		if ( layout.hideChecklist ) {
			next.hideChecklist = true;
		}

		save( next );
		speak( __( 'Dashboard reset to the default.', 'modal-kit' ) );
	};

	// Dragging a panel by its header.
	// The dragged panel, also in a ref: the first dragover can come before
	// React has re-rendered with the state.
	const dragRef = useRef( null );

	const onDrag = ( event, id ) => {
		event.dataTransfer.effectAllowed = 'move';
		event.dataTransfer.setData( 'text/plain', id );
		dragRef.current = id;
		setDragging( id );
	};

	/**
	 * Where a drop at the pointer would put the panel: before the first
	 * panel whose middle is below the pointer, else at the column's end.
	 *
	 * @param {DragEvent} event  Drag event on a column.
	 * @param {string}    column main or side.
	 * @return {{ column: string, beforeId: string|null }} Target.
	 */
	const dropTarget = ( event, column ) => {
		const sections = [
			...event.currentTarget.querySelectorAll(
				':scope > .modal-kit-panel'
			),
		].filter( ( section ) => section.dataset.panel !== dragRef.current );
		const before = sections.find( ( section ) => {
			const box = section.getBoundingClientRect();

			return event.clientY < box.top + box.height / 2;
		} );

		return { column, beforeId: before?.dataset.panel ?? null };
	};

	const onDragOver = ( event, column ) => {
		if ( ! dragRef.current ) {
			return;
		}

		event.preventDefault();
		event.dataTransfer.dropEffect = 'move';

		const target = dropTarget( event, column );

		if (
			dropAt?.column !== target.column ||
			dropAt?.beforeId !== target.beforeId
		) {
			setDropAt( target );
		}
	};

	const onDragEnd = () => {
		dragRef.current = null;
		setDragging( null );
		setDropAt( null );
	};

	const onDrop = ( event, column ) => {
		const id = dragRef.current;

		event.preventDefault();

		if ( id ) {
			const target = dropTarget( event, column );

			savePanels(
				placeBefore( arranged, id, target.beforeId, target.column ),
				id
			);
		}

		onDragEnd();
	};

	const hideChecklist = () => {
		save( { ...layout, hideChecklist: true } );
		speak( __( 'Checklist hidden.', 'modal-kit' ) );
	};

	const showChecklist = ! data.checklist.hidden && ! layout.hideChecklist;
	const draggingPanel = arranged.find( ( panel ) => panel.id === dragging );

	const renderColumn = ( column ) => {
		const list = inColumn( arranged, column ).filter( ( panel ) =>
			isAvailable( panel, context )
		);
		const items = [];

		list.forEach( ( panel ) => {
			if (
				dropAt?.column === column &&
				dropAt.beforeId === panel.id &&
				panel.id !== dragging
			) {
				items.push( <DropSlot key="drop" panel={ draggingPanel } /> );
			}

			items.push(
				<PanelFrame
					key={ panel.id }
					panel={ panel }
					context={ context }
					arranging={ arranging }
					position={ positionOf( arranged, panel.id ) }
					onMove={ ( by ) => moveBy( panel.id, by ) }
					onColumn={ () =>
						savePanels(
							placeBefore(
								arranged,
								panel.id,
								null,
								column === 'side' ? 'main' : 'side'
							),
							panel.id
						)
					}
					onHide={ () => {
						savePanels( setVisible( arranged, panel.id, false ) );
						speak(
							sprintf(
								/* translators: %s: panel title. */
								__(
									'%s hidden. Show it again from Screen Options.',
									'modal-kit'
								),
								panel.title
							)
						);
					} }
					onDrag={ onDrag }
					onDragEnd={ onDragEnd }
					dragging={ dragging === panel.id }
				/>
			);

			if ( column === 'main' && panel.id === 'modals' && ! arranging ) {
				items.push(
					<ProColumns key="pro-columns" context={ context } />
				);
			}
		} );

		if ( dropAt?.column === column && ! dropAt.beforeId ) {
			items.push( <DropSlot key="drop" panel={ draggingPanel } /> );
		}

		return (
			<div
				className={ `modal-kit-dashboard__column is-${ column }` }
				onDragOver={
					arranging
						? ( event ) => onDragOver( event, column )
						: undefined
				}
				onDrop={
					arranging ? ( event ) => onDrop( event, column ) : undefined
				}
			>
				{ items }
			</div>
		);
	};

	const optionsProps = {
		context,
		arranged,
		allTiles,
		chosen,
		onPanels: savePanels,
		onTiles: ( next ) => save( { ...layout, tiles: next } ),
		onReset: reset,
	};

	const tools = document.getElementById( 'modal-kit-dashboard-tools' );
	const screenOptions = document.getElementById( 'modal-kit-screen-options' );
	const updating = summary.isUpdating || modals.isUpdating;
	const summaryPanel = inColumn( arranged, 'top' ).find(
		( panel ) => panel.id === 'summary'
	);

	return (
		<>
			{ tools &&
				numbers &&
				createPortal(
					<>
						{ updating && (
							<span
								className="modal-kit-dashboard__updating"
								role="status"
							>
								<Spinner />
								{ sprintf(
									/* translators: %s: e.g. "last 7 days". */
									__( 'Updating for the %s…', 'modal-kit' ),
									rangeLabel( range ).toLowerCase()
								) }
							</span>
						) }
						<PauseToggle state={ pause } onChange={ setPause } />
						<Button
							variant="secondary"
							className="modal-kit-dashboard__customise"
							onClick={ () => setSheetOpen( true ) }
						>
							{ __( 'Customise', 'modal-kit' ) }
						</Button>
						<SelectControl
							__next40pxDefaultSize
							__nextHasNoMarginBottom
							hideLabelFromVision
							label={ __( 'Date range', 'modal-kit' ) }
							value={ range }
							options={ data.ranges.map( ( value ) => ( {
								value,
								label: rangeLabel( value ),
							} ) ) }
							onChange={ setRange }
						/>
					</>,
					tools
				) }
			{ screenOptions &&
				numbers &&
				createPortal(
					<LayoutOptions
						{ ...optionsProps }
						onArrange={ startArranging }
					/>,
					screenOptions
				) }
			{ sheetOpen && (
				<Modal
					title={ __( 'Customise Dashboard', 'modal-kit' ) }
					onRequestClose={ () => setSheetOpen( false ) }
					isFullScreen
					className="modal-kit-customise"
					headerActions={
						<Button
							variant="primary"
							onClick={ () => setSheetOpen( false ) }
						>
							{ __( 'Done', 'modal-kit' ) }
						</Button>
					}
				>
					<LayoutOptions { ...optionsProps } asSheet />
				</Modal>
			) }
			<DashboardGuide enabled={ data.guides } asked={ data.openGuide } />
			<PauseBanner state={ pause } onChange={ setPause } />
			<Milestone milestone={ data.milestone } />
			{ saveError && (
				<Notice
					status="error"
					className="modal-kit-dashboard__notice"
					onRemove={ () => setSaveError( false ) }
				>
					{ __(
						'Your layout couldn’t be saved. Try again in a moment.',
						'modal-kit'
					) }
				</Notice>
			) }
			{ arranging && (
				<div className="modal-kit-dashboard__arranging">
					<p>
						{ __(
							'Drag a panel by its header, or use ▲ ▼ to move it with the keyboard. The order is saved for you only.',
							'modal-kit'
						) }
					</p>
					<Button
						variant="primary"
						onClick={ () => setArranging( false ) }
					>
						{ __( 'Done', 'modal-kit' ) }
					</Button>
				</div>
			) }
			{ firstRun ? (
				<div className="modal-kit-dashboard__columns">
					<div className="modal-kit-dashboard__column is-main">
						{ showChecklist && (
							<Checklist data={ data } onHide={ hideChecklist } />
						) }
						<Starters data={ data } />
					</div>
					<div className="modal-kit-dashboard__column is-side">
						<NoNumbers />
						<section
							className="modal-kit-panel is-setup"
							aria-labelledby="modal-kit-panel-setup-title"
						>
							<div className="modal-kit-panel__header">
								<h2
									className="modal-kit-panel__title"
									id="modal-kit-panel-setup-title"
								>
									{ __( 'Your setup', 'modal-kit' ) }
								</h2>
								<div className="modal-kit-panel__actions">
									{ data.can.settings && (
										<a href={ data.urls.settings }>
											{ __( 'Settings', 'modal-kit' ) }
										</a>
									) }
								</div>
							</div>
							<div className="modal-kit-panel__body">
								<SetupPanel context={ context } />
							</div>
						</section>
					</div>
				</div>
			) : (
				<>
					{ summaryPanel && summaryPanel.render && (
						<summaryPanel.render context={ context } />
					) }
					{ showChecklist && (
						<Checklist data={ data } onHide={ hideChecklist } />
					) }
					<div
						className={ `modal-kit-dashboard__columns${
							arranging ? ' is-arranging' : ''
						}` }
					>
						{ renderColumn( 'main' ) }
						{ renderColumn( 'side' ) }
					</div>
				</>
			) }
		</>
	);
}

/**
 * Where a dragged panel will land.
 *
 * @param {Object} props       Props.
 * @param {Object} props.panel The panel being dragged.
 * @return {Element} Slot.
 */
function DropSlot( { panel } ) {
	return (
		<div className="modal-kit-drop-slot" aria-hidden="true">
			{ sprintf(
				/* translators: %s: panel title. */
				__( 'Drop “%s” here', 'modal-kit' ),
				panel?.title ?? ''
			) }
		</div>
	);
}
