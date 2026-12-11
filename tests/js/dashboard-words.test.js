/**
 * The words of Where they're seen (admin/dashboard/words.js).
 */
import { describe, expect, it } from 'vitest';

import { rateLine } from '../../src/admin/dashboard/words';

describe( 'rateLine', () => {
	it( 'is the click rate on one device', () => {
		const row = {
			shown: { mobile: 1000, desktop: 0 },
			clicks: { mobile: 59, desktop: 0 },
		};

		expect( rateLine( row, 'mobile' ) ).toBe( '5.9% on mobile' );
		expect( rateLine( row, 'desktop' ) ).toBe( '— on desktop' );
	} );
} );
