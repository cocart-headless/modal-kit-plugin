/**
 * Which status the Updates screen shows, worked out from the update state.
 */
import { __, sprintf } from '@wordpress/i18n';
import { dateI18n, getSettings, humanTimeDiff } from '@wordpress/date';

/**
 * "Checked 2 hours ago", or nothing before the first check.
 *
 * @param {number} seconds Unix time.
 * @return {string} Text.
 */
export function checkedText( seconds ) {
	return seconds
		? sprintf(
				/* translators: %s: how long ago, such as 2 hours ago. */
				__( 'Checked %s', 'modal-kit' ),
				humanTimeDiff( new Date( seconds * 1000 ) )
			)
		: '';
}

const join = ( parts ) => parts.filter( Boolean ).join( ' · ' );

/**
 * "A", "A and B", or "A, B and C".
 *
 * @param {string[]} names Names.
 * @return {string} Text.
 */
function andList( names ) {
	if ( names.length < 2 ) {
		return names[ 0 ] ?? '';
	}

	return sprintf(
		/* translators: 1: names separated by commas, 2: the last name. */
		__( '%1$s and %2$s', 'modal-kit' ),
		names.slice( 0, -1 ).join( ', ' ),
		names[ names.length - 1 ]
	);
}

/**
 * Which status the Updates screen shows, from Modal Kit's state and the
 * other plugins that update with it.
 *
 * @param {Object} state Modal Kit's update state, with `products`.
 * @return {{tone: string, title: string, detail: string, kind: string, url?: string}} Status.
 */
export function updateStatus( state ) {
	const all = [
		{
			name: __( 'Modal Kit', 'modal-kit' ),
			version: state.version,
			update: state.update,
			offline: state.offline,
			failed: state.failed,
			checkedAt: state.checkedAt,
			licensed: true,
		},
		...( state.products ?? [] ),
	];
	const failed = all.find( ( item ) => item.failed );

	if ( failed ) {
		return {
			tone: 'bad',
			kind: 'check',
			title: sprintf(
				/* translators: 1: plugin name, 2: version. */
				__( '%1$s %2$s didn’t install', 'modal-kit' ),
				failed.name,
				failed.failed
			),
			detail: __(
				'The download didn’t pass its safety check, so nothing was changed. Try again later, or download it from ModalKitWP.com.',
				'modal-kit'
			),
		};
	}

	if ( all.some( ( item ) => item.offline ) ) {
		return {
			tone: 'warn',
			kind: 'check',
			title: __( 'Couldn’t check for updates', 'modal-kit' ),
			detail: __(
				'ModalKitWP.com couldn’t be reached on the last check. Everything keeps working, and it tries again within the hour.',
				'modal-kit'
			),
		};
	}

	const named = ( item ) => `${ item.name } ${ item.version }`;
	// The oldest check, so the line never claims more than is true.
	const times = all.map( ( item ) => item.checkedAt ).filter( Boolean );
	const checked = checkedText( times.length ? Math.min( ...times ) : 0 );

	if ( state.pausedUntil ) {
		return {
			tone: 'paused',
			kind: 'resume',
			title: sprintf(
				/* translators: %s: date. */
				__( 'Updates are paused until %s', 'modal-kit' ),
				dateI18n(
					getSettings().formats.date,
					new Date( state.pausedUntil * 1000 )
				)
			),
			detail: join( [ all.map( named ).join( ' · ' ), checked ] ),
		};
	}

	const ready = all.filter( ( item ) => item.update && item.licensed );

	if ( ready.length > 1 ) {
		return {
			tone: 'new',
			kind: 'update',
			url: state.pluginsUrl,
			title: sprintf(
				/* translators: %s: plugin names, such as Modal Kit and Modal Kit Pro. */
				__( 'Updates are ready for %s', 'modal-kit' ),
				andList( ready.map( ( item ) => item.name ) )
			),
			detail: join( [
				...ready.map(
					( item ) =>
						`${ item.name } ${ item.version } → ${ item.update }`
				),
				checked,
			] ),
		};
	}

	if ( ready.length === 1 ) {
		const [ item ] = ready;
		const others = all.filter( ( other ) => other !== item );

		return {
			tone: 'new',
			kind: 'update',
			url: state.pluginsUrl,
			title: sprintf(
				/* translators: 1: plugin name, 2: new version. */
				__( '%1$s %2$s is ready to install', 'modal-kit' ),
				item.name,
				item.update
			),
			detail: join( [
				sprintf(
					/* translators: %s: installed version. */
					__( 'You have %s', 'modal-kit' ),
					item.version
				),
				...others.map( ( other ) =>
					other.licensed
						? sprintf(
								/* translators: %s: plugin name and version. */
								__( '%s is up to date', 'modal-kit' ),
								named( other )
							)
						: ''
				),
				checked,
			] ),
		};
	}

	const unlicensed = all.find( ( item ) => ! item.licensed );

	if ( unlicensed ) {
		const licensed = all.filter( ( item ) => item.licensed );

		return {
			tone: 'warn',
			kind: 'license',
			url: unlicensed.licenseUrl,
			title: sprintf(
				/* translators: 1: what is up to date, such as Modal Kit 1.1.0, 2: plugin name. */
				__( '%1$s is up to date · %2$s updates are off', 'modal-kit' ),
				andList( licensed.map( named ) ),
				unlicensed.name
			),
			detail: sprintf(
				/* translators: %s: plugin name and version. */
				__(
					'%s keeps working, but it can’t update until its license is active again.',
					'modal-kit'
				),
				named( unlicensed )
			),
		};
	}

	return {
		tone: 'ok',
		kind: 'check',
		title:
			all.length > 1
				? sprintf(
						/* translators: %s: plugin names and versions, such as Modal Kit 1.1.0 and Modal Kit Pro 1.1.0. */
						__( '%s are up to date', 'modal-kit' ),
						andList( all.map( named ) )
					)
				: sprintf(
						/* translators: %s: plugin name and version. */
						__( '%s is up to date', 'modal-kit' ),
						named( all[ 0 ] )
					),
		detail: join( [
			checked,
			all.length > 1
				? sprintf(
						/* translators: %s: the other plugins' names, such as Modal Kit Pro. */
						__(
							'Updates come from ModalKitWP.com. %s updates need an active license.',
							'modal-kit'
						),
						andList( all.slice( 1 ).map( ( item ) => item.name ) )
					)
				: __(
						'Updates come from ModalKitWP.com. They need no license key.',
						'modal-kit'
					),
		] ),
	};
}
