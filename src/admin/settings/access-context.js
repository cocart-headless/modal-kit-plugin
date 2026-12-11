/**
 * Settings → Access's unsaved boxes. They live with the page, not the
 * section, so the save bar can count, save and discard them with the rest.
 */
import { createContext } from '@wordpress/element';

/**
 * { roles, setRoles, enforced } while the Settings page is open.
 */
export const AccessContext = createContext( {
	roles: [],
	setRoles: () => {},
	enforced: true,
} );
