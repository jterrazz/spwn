import { describe, expect, test } from 'vitest';

import { resolveLevel } from '../levels.ts';

describe('levels', () => {
    const levels = {
        all: 'Tailnet only',
        devices: { old: 'Tailnet only, SSH from the old cluster' },
        machines: { web: 'Port 8080 shared' },
    };

    test('the nearest value wins: the machine, then its device, then all machines', () => {
        // Given - the levels above
        // When - three machines are resolved
        const web = resolveLevel(levels, { device: 'mac-mini', id: 'web', isDevice: false }, false);
        const cluster = resolveLevel(
            levels,
            { device: 'old', id: 'cluster', isDevice: false },
            false,
        );
        const dev = resolveLevel(levels, { device: 'mac-mini', id: 'dev', isDevice: false }, false);

        // Then - each value and where it comes from
        expect([web?.value, web?.from]).toStrictEqual(['Port 8080 shared', 'here']);
        expect([cluster?.value, cluster?.from]).toStrictEqual([
            'Tailnet only, SSH from the old cluster',
            'device',
        ]);
        expect([dev?.value, dev?.from, dev?.chain.length, dev?.winner]).toStrictEqual([
            'Tailnet only',
            'all',
            3,
            0,
        ]);
    });

    test('a device reads its own level as here; an extension of devices alone resolves on no machine', () => {
        // Given - the levels above
        // Then - a device's own value is here; a machine has none for a devices-only extension
        expect(resolveLevel(levels, { device: 'old', id: 'old', isDevice: true }, true)?.from).toBe(
            'here',
        );
        expect(
            resolveLevel(levels, { device: 'old', id: 'cluster', isDevice: false }, true),
        ).toBeUndefined();
        expect(
            resolveLevel(
                { devices: {}, machines: {} },
                { device: 'a', id: 'b', isDevice: false },
                false,
            ),
        ).toBeUndefined();
    });
});
