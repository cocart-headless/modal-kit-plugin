/**
 * Tools: export and import, testing helpers, and what happens when the
 * plugin is deleted.
 */
import { __, _n, sprintf } from '@wordpress/i18n';
import apiFetch from '@wordpress/api-fetch';
import {
	Button,
	CheckboxControl,
	DropZone,
	FormFileUpload,
	Modal,
	ToggleControl,
} from '@wordpress/components';
import { applyFilters } from '@wordpress/hooks';
import { useState } from '@wordpress/element';

import { clearAll } from '../../runtime/storage';
import { PauseDialog, resumeAll, usePauseState } from '../pause';
import { historyLine } from '../pause/words';
import { Help, Row, Section, isAdmin, useSettingsTab } from './components';

/**
 * Pause all modals: acts at once, so it isn't part of the save bar.
 *
 * @param {Object}                                    props        Props.
 * @param {(status: string, message: string) => void} props.notify Shows a message.
 * @return {Element|null} Card.
 */
function PauseAll( { notify } ) {
	const [ pause, setPause ] = usePauseState( window.modalKitSettings?.pause );
	const [ asking, setAsking ] = useState( false );
	const [ busy, setBusy ] = useState( false );

	if ( ! pause?.canPause ) {
		return null;
	}

	const resume = async () => {
		setBusy( true );

		try {
			setPause( await resumeAll() );
			notify( 'success', __( 'Modals are showing again.', 'modal-kit' ) );
		} catch ( error ) {
			notify( 'error', error.message );
		}

		setBusy( false );
	};

	const history = ( pause.history ?? [] ).slice( 0, 5 );

	return (
		<Section
			id="modal-kit-card-pause"
			title={ __( 'Pause all modals', 'modal-kit' ) }
			description={ __(
				'Stops every modal on the site at once without changing any of them. It acts straight away, so there’s nothing to save.',
				'modal-kit'
			) }
			isNew
		>
			<Row
				label={ __( 'Pause all', 'modal-kit' ) }
				anchor="modal-kit-row-pause-all"
			>
				<p>
					{ pause.paused
						? pause.sentence
						: __( 'Modals are showing.', 'modal-kit' ) }
				</p>
				{ pause.paused ? (
					<Button
						variant="primary"
						onClick={ resume }
						isBusy={ busy }
						disabled={ busy }
						accessibleWhenDisabled
						__next40pxDefaultSize
					>
						{ __( 'Resume all now', 'modal-kit' ) }
					</Button>
				) : (
					<Button
						variant="secondary"
						isDestructive
						onClick={ () => setAsking( true ) }
						__next40pxDefaultSize
					>
						{ __( 'Pause all…', 'modal-kit' ) }
					</Button>
				) }
				<Help>
					{ __(
						'Also on the Dashboard, next to Screen Options, and in the command palette (Ctrl+K or ⌘K).',
						'modal-kit'
					) }
				</Help>
			</Row>
			{ history.length > 0 && (
				<Row
					label={ __( 'Recently', 'modal-kit' ) }
					anchor="modal-kit-row-pause-history"
				>
					<ul className="modal-kit-pause-history">
						{ history.map( ( entry ) => (
							<li key={ `${ entry.action }-${ entry.at }` }>
								{ historyLine( entry ) }
							</li>
						) ) }
					</ul>
				</Row>
			) }
			{ asking && (
				<PauseDialog
					state={ pause }
					onClose={ () => setAsking( false ) }
					onDone={ ( next ) => {
						setPause( next );
						notify(
							'success',
							__( 'All modals are paused.', 'modal-kit' )
						);
					} }
				/>
			) }
		</Section>
	);
}

export default function Tools( { notify } ) {
	const [ tools, update ] = useSettingsTab( 'tools' );
	const [ withSettings, setWithSettings ] = useState( true );
	const [ replace, setReplace ] = useState( false );
	const [ busy, setBusy ] = useState( false );
	const [ confirming, setConfirming ] = useState( false );
	const modals = window.modalKitSettings?.site?.modals ?? 0;
	const admin = isAdmin();

	const download = async () => {
		setBusy( true );
		try {
			const data = await apiFetch( {
				path: `/modal-kit/v1/export?settings=${ withSettings ? 1 : 0 }`,
			} );
			const blob = new window.Blob( [ JSON.stringify( data, null, 2 ) ], {
				type: 'application/json',
			} );
			const link = document.createElement( 'a' );
			link.href = window.URL.createObjectURL( blob );
			link.download = `modal-kit-${ new Date().toISOString().slice( 0, 10 ) }.json`;
			link.click();
			window.URL.revokeObjectURL( link.href );
		} catch ( error ) {
			notify( 'error', error.message );
		}
		setBusy( false );
	};

	const importFile = async ( file ) => {
		if ( ! file ) {
			return;
		}

		setBusy( true );
		try {
			const data = JSON.parse( await file.text() );
			const result = await apiFetch( {
				path: '/modal-kit/v1/import',
				method: 'POST',
				data: { data, replace },
			} );
			notify(
				'success',
				sprintf(
					/* translators: 1: created, 2: updated, 3: skipped. */
					__(
						'Imported: %1$d new, %2$d updated, %3$d skipped.',
						'modal-kit'
					),
					result.created,
					result.updated,
					result.skipped
				) +
					( result.settings
						? ' ' +
							__(
								'Settings imported. Reload to see them.',
								'modal-kit'
							)
						: '' )
			);
		} catch ( error ) {
			notify(
				'error',
				error instanceof SyntaxError
					? __( 'That file isn’t valid JSON.', 'modal-kit' )
					: error.message
			);
		}
		setBusy( false );
	};

	/**
	 * Extra rows for the Testing card: components taking { notify }.
	 */
	const extraRows = applyFilters( 'modalKit.toolsRows', [] );

	return (
		<>
			<PauseAll notify={ notify } />
			{ admin && (
				<Section
					id="modal-kit-card-move"
					title={ __( 'Move modals between sites', 'modal-kit' ) }
				>
					<Row
						label={ __( 'Export', 'modal-kit' ) }
						anchor="modal-kit-row-export"
					>
						<p>
							{ __(
								'Download modals with their triggers and rules, to move them between sites.',
								'modal-kit'
							) }
						</p>
						<CheckboxControl
							__nextHasNoMarginBottom
							label={ sprintf(
								/* translators: %d: number of modals. */
								_n(
									'All modals (%d)',
									'All modals (%d)',
									modals,
									'modal-kit'
								),
								modals
							) }
							checked
							disabled
							onChange={ () => {} }
						/>
						<CheckboxControl
							__nextHasNoMarginBottom
							label={ __( 'Include settings', 'modal-kit' ) }
							checked={ withSettings }
							onChange={ setWithSettings }
						/>
						<div>
							<Button
								variant="secondary"
								onClick={ download }
								disabled={ busy }
								__next40pxDefaultSize
							>
								{ __( 'Download .json', 'modal-kit' ) }
							</Button>
						</div>
					</Row>
					<Row
						label={ __( 'Import', 'modal-kit' ) }
						anchor="modal-kit-row-import"
					>
						<div className="modal-kit-dropzone">
							<div className="modal-kit-dropzone__text">
								{ __(
									'Drop a Modal Kit .json file here, or',
									'modal-kit'
								) }{ ' ' }
								<FormFileUpload
									accept="application/json,.json"
									onChange={ ( event ) =>
										importFile( event.target.files?.[ 0 ] )
									}
									render={ ( { openFileDialog } ) => (
										<Button
											variant="link"
											onClick={ openFileDialog }
											disabled={ busy }
										>
											{ __(
												'choose a file',
												'modal-kit'
											) }
										</Button>
									) }
								/>
							</div>
							<DropZone
								onFilesDrop={ ( files ) =>
									importFile( files[ 0 ] )
								}
							/>
						</div>
						<CheckboxControl
							__nextHasNoMarginBottom
							label={ __(
								'Replace modals with the same slug',
								'modal-kit'
							) }
							help={
								replace
									? __(
											'Modals with the same slug are overwritten.',
											'modal-kit'
										)
									: __(
											'Modals with the same slug are skipped.',
											'modal-kit'
										)
							}
							checked={ replace }
							onChange={ setReplace }
						/>
					</Row>
				</Section>
			) }

			<Section
				id="modal-kit-card-testing"
				title={ __( 'Testing', 'modal-kit' ) }
			>
				<Row
					label={ __( 'Already seen', 'modal-kit' ) }
					anchor="modal-kit-row-seen"
				>
					<div>
						<Button
							variant="secondary"
							onClick={ () => {
								clearAll();
								notify(
									'success',
									__(
										'This browser will see every modal again as a first-time visitor.',
										'modal-kit'
									)
								);
							} }
							__next40pxDefaultSize
						>
							{ __(
								'Reset “already seen” for my browser',
								'modal-kit'
							) }
						</Button>
					</div>
					<Help>
						{ __(
							'Shows every modal again as a first-time visitor, so you can test frequency rules.',
							'modal-kit'
						) }
					</Help>
				</Row>
				<Row
					label={ __( 'Debug mode', 'modal-kit' ) }
					anchor="modal-kit-row-debug"
				>
					<ToggleControl
						__nextHasNoMarginBottom
						label={ __(
							'Log why each modal did or didn’t open',
							'modal-kit'
						) }
						help={ __(
							'Admins only. Messages appear in the browser console as [modal-kit].',
							'modal-kit'
						) }
						checked={ tools.debug }
						onChange={ ( debug ) => update( { debug } ) }
					/>
				</Row>
				{ admin && (
					<Row
						label={ __( 'Setup wizard', 'modal-kit' ) }
						anchor="modal-kit-row-wizard"
					>
						<div>
							<Button
								variant="secondary"
								href={ window.modalKitSettings?.wizardUrl }
								__next40pxDefaultSize
							>
								{ __( 'Run setup again', 'modal-kit' ) }
							</Button>
						</div>
						<Help>
							{ __(
								'Walks through the look, behaviour and a first modal again. It only changes the settings you confirm.',
								'modal-kit'
							) }
						</Help>
					</Row>
				) }
				{ extraRows.map( ( ExtraRow, index ) => (
					<ExtraRow key={ index } notify={ notify } />
				) ) }
			</Section>

			{ admin && (
				<Section
					id="modal-kit-card-danger"
					tone="danger"
					title={ __( 'Danger zone', 'modal-kit' ) }
				>
					<Row
						label={ __(
							'When the plugin is deleted',
							'modal-kit'
						) }
						anchor="modal-kit-row-uninstall"
					>
						<ToggleControl
							__nextHasNoMarginBottom
							label={ __(
								'Delete all modals and settings',
								'modal-kit'
							) }
							help={
								tools.deleteOnUninstall
									? __(
											'On: deleting Modal Kit from Plugins removes every modal, style and setting for good. Deactivating is still safe.',
											'modal-kit'
										)
									: __(
											'Off, so deactivating or reinstalling never loses your work.',
											'modal-kit'
										)
							}
							checked={ tools.deleteOnUninstall }
							onChange={ ( on ) =>
								on
									? setConfirming( true )
									: update( { deleteOnUninstall: false } )
							}
						/>
					</Row>
				</Section>
			) }

			{ confirming && (
				<Modal
					title={ __(
						'Delete everything on uninstall?',
						'modal-kit'
					) }
					onRequestClose={ () => setConfirming( false ) }
					className="modal-kit-sheet"
					size="small"
				>
					<p>
						{ sprintf(
							/* translators: %d: number of modals. */
							_n(
								'When you delete Modal Kit from Plugins, %d modal, your styles and every setting will be removed for good. Deactivating is still safe.',
								'When you delete Modal Kit from Plugins, %d modals, your styles and every setting will be removed for good. Deactivating is still safe.',
								modals,
								'modal-kit'
							),
							modals
						) }
					</p>
					<p>
						{ __(
							'This takes effect when you save.',
							'modal-kit'
						) }
					</p>
					<div className="modal-kit-dialog-actions">
						<Button
							variant="tertiary"
							onClick={ () => setConfirming( false ) }
							__next40pxDefaultSize
						>
							{ __( 'Cancel', 'modal-kit' ) }
						</Button>
						<Button
							variant="primary"
							isDestructive
							onClick={ () => {
								update( { deleteOnUninstall: true } );
								setConfirming( false );
							} }
							__next40pxDefaultSize
						>
							{ __( 'Turn on', 'modal-kit' ) }
						</Button>
					</div>
				</Modal>
			) }
		</>
	);
}
