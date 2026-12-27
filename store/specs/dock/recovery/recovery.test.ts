import { rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { effect } from '../../../machines/plugins/dock/effect.ts';
import { cleanup, dockOf, mac, recovery, run } from '../__setup__/mac.ts';

function setApps(at: string, app: string): number {
    const [write] = effect().set?.(JSON.stringify({ apps: [app] })) ?? [];
    return run(at, write?.run() ?? []);
}

describe('recovery', () => {
    afterEach(cleanup);

    test('a failed URL read on undo keeps the pins and recovery files for a retry', () => {
        // Given - Zed replaced Safari and the URL alone cannot be read
        const at = mac();
        const original = dockOf(at);
        expect(setApps(at, 'Zed')).toBe(0);
        const saved = [dockOf(at), recovery(at)];
        const undo = effect().undo[0]?.run() ?? [];
        const marker = join(at, 'fail-url');
        writeFileSync(marker, '');

        // When - undo reads the tile
        const exit = run(at, undo);

        // Then - nothing changes until the URL is readable again
        expect(exit).not.toBe(0);
        expect([dockOf(at), recovery(at)]).toStrictEqual(saved);
        rmSync(marker);
        expect([run(at, undo), dockOf(at), recovery(at)]).toStrictEqual([0, original, []]);
    });

    test.each([false, true])(
        'a replacement never depends on a post-write export (repeat %s)',
        (repeat) => {
            // Given - exports would fail only after Zed became live
            const at = mac();
            const original = dockOf(at);
            expect(repeat ? setApps(at, 'Terminal') : 0).toBe(0);
            const marker = join(at, 'fail-after');
            writeFileSync(marker, '');
            writeFileSync(join(at, 'check-order'), '');

            // When - Zed is pinned
            const exit = setApps(at, 'Zed');
            rmSync(marker);
            rmSync(join(at, 'check-order'));

            // Then - the backup and checksum were ready before the live write and undo restores Safari
            expect([exit, dockOf(at).includes('Zed.app'), recovery(at).length]).toStrictEqual([
                0,
                true,
                2,
            ]);
            expect([run(at, effect().undo[0]?.run() ?? []), dockOf(at)]).toStrictEqual([
                0,
                original,
            ]);
        },
    );

    test.each([false, true])('an unreadable replacement never lands (repeat %s)', (repeat) => {
        // Given - a field of the replacement alone cannot be read
        const at = mac();
        expect(repeat ? setApps(at, 'Terminal') : 0).toBe(0);
        const before = dockOf(at);
        const kept = repeat ? recovery(at) : [];
        writeFileSync(join(at, 'fail-candidate'), '');

        // When - Zed would replace the pins
        const exit = setApps(at, 'Zed');

        // Then - the domain and any existing recovery files stay byte for byte
        expect(exit).not.toBe(0);
        expect([dockOf(at), recovery(at)]).toStrictEqual([before, kept]);
    });

    test('a missing checksum cannot authorize forgetting the only backup', () => {
        // Given - a previous write left the backup alone
        const at = mac();
        expect(setApps(at, 'Zed')).toBe(0);
        rmSync(join(at, '.config/dock-spwn/persistent-apps.sum'));
        const before = [dockOf(at), recovery(at)];

        // When - the owner asks for undo
        const exit = run(at, effect().undo[0]?.run() ?? []);

        // Then - ownership is unknown and recovery stays possible
        expect(exit).not.toBe(0);
        expect([dockOf(at), recovery(at)]).toStrictEqual(before);
    });

    test('a combined write restores an absent autohide key after reading a file tile', () => {
        // Given - a Dock with Safari but no autohide preference
        const at = mac();
        const before = dockOf(at).replace('autohide:1\n', '');
        writeFileSync(join(at, '.fake-dock'), before);
        const [write] = effect().set?.(JSON.stringify({ apps: ['Zed'], autohide: true })) ?? [];

        // When - both parts are written and undone
        const exit = run(at, write?.run() ?? []);
        const written = dockOf(at);
        const undone = run(at, effect().undo[0]?.run() ?? []);

        // Then - both were applied, and the original domain is restored exactly
        expect([exit, written.includes('Zed.app'), written.includes('autohide:1')]).toStrictEqual([
            0,
            true,
            true,
        ]);
        expect([undone, dockOf(at), recovery(at)]).toStrictEqual([0, before, []]);
    });

    test('a prior true preference is restored after a second combined write', () => {
        // Given - the Dock originally hides itself
        const at = mac();
        const original = dockOf(at);
        const [first] =
            effect().set?.(JSON.stringify({ apps: ['Terminal'], autohide: false })) ?? [];
        const [next] = effect().set?.(JSON.stringify({ apps: ['Zed'], autohide: true })) ?? [];

        // When - both writes are undone together
        const exits = [first, next, effect().undo[0]].map((step) => run(at, step?.run() ?? []));

        // Then - the first preference and all original pins return
        expect(exits).toStrictEqual([0, 0, 0]);
        expect(dockOf(at).split('\n').toSorted()).toStrictEqual(original.split('\n').toSorted());
    });

    test('an unreadable preference blocks both a new list and an undo', () => {
        // Given - the pinned list is readable and the saved preference is not
        const at = mac();
        const [first] =
            effect().set?.(JSON.stringify({ apps: ['Terminal'], autohide: false })) ?? [];
        expect(run(at, first?.run() ?? [])).toBe(0);
        const before = [dockOf(at), recovery(at)];
        writeFileSync(join(at, 'fail-hide'), '');

        // When - writing the apps alone or undoing the whole change would restore the preference
        const again = setApps(at, 'Zed');
        const undo = run(at, effect().undo[0]?.run() ?? []);

        // Then - the live list and all recovery files stay intact
        expect(again).not.toBe(0);
        expect(undo).not.toBe(0);
        expect([dockOf(at), recovery(at)]).toStrictEqual(before);
    });

    test('a changed backup cannot overwrite the Dock', () => {
        // Given - the saved array has been replaced with a different valid array
        const at = mac();
        expect(setApps(at, 'Zed')).toBe(0);
        writeFileSync(join(at, '.config/dock-spwn/persistent-apps.plist'), 'pa\n');
        const before = [dockOf(at), recovery(at)];

        // When - undo checks the saved checksum
        const exit = run(at, effect().undo[0]?.run() ?? []);

        // Then - it refuses and preserves both the domain and the evidence
        expect(exit).not.toBe(0);
        expect([dockOf(at), recovery(at)]).toStrictEqual(before);
    });
});
