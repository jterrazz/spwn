import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { effect } from '../../../plugins/dock/effect.ts';
import { cleanup, dockOf, mac, recovery, run, tile } from '../__setup__/mac.ts';

const undo = effect().undo[0]?.run() ?? [];
const notes = tile('/Applications/Notes.app');
const pending = '.config/dock-spwn/pending';
const files = ['persistent-apps.plist', 'persistent-apps.sum', 'autohide.before', 'autohide.sum'];

function set(at: string, value: object): number {
    return run(at, effect().set?.(JSON.stringify(value))[0]?.run() ?? []);
}

function marker(at: string, name: string, value = ''): void {
    writeFileSync(join(at, name), value);
}

function lines(at: string): string[] {
    return dockOf(at).split('\n').toSorted();
}

describe('transaction', () => {
    afterEach(cleanup);

    test('stage allocation failure releases only this attempt’s empty pending directory', () => {
        // Given - mktemp cannot create a staging directory
        const at = mac();
        const original = dockOf(at);
        writeFileSync(join(at, '.bin/mktemp'), '#!/bin/sh\nexit 1\n', { mode: 0o755 });

        // Then - a fresh attempt and undo can proceed
        expect(set(at, { autohide: false })).not.toBe(0);
        expect([existsSync(join(at, pending)), dockOf(at)]).toStrictEqual([false, original]);
        rmSync(join(at, '.bin/mktemp'));
        expect([set(at, { autohide: false }), run(at, undo), lines(at)]).toStrictEqual([
            0,
            0,
            original.split('\n').toSorted(),
        ]);
    });

    test.each(['hide', 'apps', 'both'])('outside edits survive %s write and undo', (part) => {
        // Given - the last validation changes an unmanaged preference and possibly the pins
        const at = mac();
        const value = {
            ...(part === 'hide' ? {} : { apps: ['Zed'] }),
            ...(part === 'apps' ? {} : { autohide: false }),
        };
        marker(at, 'edit', `${dockOf(at)}${part === 'hide' ? `${notes}\n` : ''}size:7\n`);

        // When - the same preference changes again during undo
        const exit = set(at, value);
        const live = dockOf(at);
        marker(at, 'edit', live.replace('size:7', 'size:9'));
        const undone = run(at, undo);

        // Then - only the managed keys were written
        expect([
            exit,
            undone,
            live.includes('size:7'),
            dockOf(at).includes('size:9'),
        ]).toStrictEqual([0, 0, true, true]);
        expect(dockOf(at).includes(notes)).toBe(part === 'hide');
        const writes = readFileSync(join(at, 'writes'), 'utf8').trim().split('\n');
        const keys = [
            part === 'apps' ? [] : ['write autohide'],
            part === 'hide' ? [] : ['write persistent-apps'],
        ].flat();
        expect(writes).toStrictEqual([...keys, ...keys]);
    });

    test.each(['hide', 'apps'])('a competing %s edit stops both write and undo', (part) => {
        // Given - both keys are managed
        const at = mac();
        expect(set(at, { apps: ['Terminal'], autohide: false })).toBe(0);
        const saved = recovery(at);
        const live = dockOf(at);
        const edited =
            part === 'hide' ? live.replace('autohide:0', 'autohide:1') : `${live}${notes}\n`;

        // When - a competing edit lands at the final validation of each action
        marker(at, 'edit', edited);
        const exit = set(at, { apps: ['Zed'], autohide: true });
        const after = [dockOf(at), recovery(at)];
        marker(at, '.fake-dock', live);
        marker(at, 'edit', edited);
        const undone = run(at, undo);

        // Then - neither action overwrote the competing edit or consumed the evidence
        expect(exit).not.toBe(0);
        expect(undone).not.toBe(0);
        expect([after, dockOf(at), recovery(at)]).toStrictEqual([[edited, saved], edited, saved]);
    });

    test.each([...files.map((file) => `save-${file}`), ...files.map((file) => `publish-${file}`)])(
        'failure of %s preserves the previous confirmed recovery',
        (step) => {
            // Given - an earlier combined change still owns the live values
            const at = mac();
            const original = lines(at);
            expect(set(at, { apps: ['Terminal'], autohide: false })).toBe(0);
            const saved = [dockOf(at), recovery(at)];
            marker(at, `fail-${step}`);

            // When - one rename fails during a combined replacement
            const exit = set(at, { apps: ['Zed'], autohide: true });

            // Then - the earlier recovery remains usable as a whole
            expect(exit).not.toBe(0);
            expect([dockOf(at), recovery(at)]).toStrictEqual(saved);
            expect([run(at, undo), lines(at), recovery(at)]).toStrictEqual([0, original, []]);
        },
    );

    test.each(files)('a failed first publication of %s leaves no ownership', (file) => {
        // Given - a fresh Dock and one failing move
        const at = mac();
        const original = dockOf(at);
        marker(at, `fail-publish-${file}`);

        // When - the first combined change is refused
        const exit = set(at, { apps: ['Zed'], autohide: false });

        // Then - there are no tentative records
        expect(exit).not.toBe(0);
        expect([dockOf(at), recovery(at)]).toStrictEqual([original, []]);
    });

    test.each(['autohide', 'persistent-apps'])(
        'a refused %s write cannot freeze the first baseline',
        (key) => {
            // Given - one key cannot be written
            const at = mac();
            marker(at, `refuse-${key}`);
            const original = lines(at);
            const value = { apps: ['Zed'], autohide: false };
            const failed = set(at, value);
            const after = [lines(at), recovery(at)];

            // When - the owner pins Notes before a successful retry and undo
            rmSync(join(at, `refuse-${key}`));
            marker(at, '.fake-dock', `autohide:1\npa\n${notes}\n`);
            const owner = lines(at);
            const retry = set(at, value);

            // Then - the old failed attempt left no trace and Notes returns
            expect(failed).not.toBe(0);
            expect(after).toStrictEqual([original, []]);
            expect([retry, run(at, undo), lines(at)]).toStrictEqual([0, 0, owner]);
        },
    );

    test.each(['write', 'undo'])(
        'an edit between key writes during %s protects the pins',
        (action) => {
            // Given - the pin list will change after the boolean is written
            const at = mac();
            expect(set(at, { apps: ['Terminal'], autohide: false })).toBe(0);
            const saved = recovery(at);
            marker(at, 'between', `${notes}\n`);

            // When - the second key can no longer be changed safely
            const exit =
                action === 'undo' ? run(at, undo) : set(at, { apps: ['Zed'], autohide: true });

            // Then - compensation restores the previous boolean without losing Notes
            expect(exit).not.toBe(0);
            expect([
                dockOf(at).includes(notes),
                dockOf(at).includes('autohide:0'),
                recovery(at),
            ]).toStrictEqual([true, true, saved]);
        },
    );

    test.each(['uncertain', 'fail-commit'])(
        'an unresolved %s blocks later cleanup and writes',
        (failure) => {
            // Given - the command can change the Dock and still report failure
            const at = mac();
            expect(set(at, { apps: ['Terminal'] })).toBe(0);
            const previous = recovery(at);
            marker(at, failure);
            const failed = set(at, { apps: ['Zed'] });
            rmSync(join(at, failure), { force: true });
            const live = dockOf(at);

            // When - a second writer and undo arrive before recovery
            const again = set(at, { apps: ['Terminal'] });
            const undone = run(at, undo);

            // Then - neither uses the pending state and the previous record is intact
            expect([failed, again, undone].every((exit) => exit !== 0)).toBe(true);
            expect([
                live.includes('Zed.app'),
                dockOf(at),
                existsSync(join(at, pending)),
            ]).toStrictEqual([true, live, true]);
            expect(
                files
                    .slice(0, 2)
                    .map((name) => readFileSync(join(at, pending, 'previous', name), 'utf8')),
            ).toStrictEqual([...previous]);
        },
    );

    test('a failed rollback leaves the previous sum protected and undo blocked', () => {
        // Given - publication and then one compensating move fail
        const at = mac();
        expect(set(at, { apps: ['Terminal'], autohide: false })).toBe(0);
        const live = dockOf(at);
        const sum = readFileSync(join(at, '.config/dock-spwn/persistent-apps.sum'), 'utf8');
        marker(at, 'fail-publish-autohide.sum');
        marker(at, 'fail-restore-persistent-apps.sum');

        // When - a failed replacement is followed by undo
        const failed = set(at, { apps: ['Zed'], autohide: true });
        const undone = run(at, undo);

        // Then - the partly restored files cannot authorize cleanup
        expect([failed !== 0, undone !== 0, dockOf(at)]).toStrictEqual([true, true, live]);
        expect(readFileSync(join(at, pending, 'previous/persistent-apps.sum'), 'utf8')).toBe(sum);
    });

    test('an edit to the first key blocks compensation and later cleanup', () => {
        // Given - another writer removes the boolean just after Spwn sets it
        const at = mac();
        const live = dockOf(at).replace('autohide:1\n', '');
        marker(at, 'drop-hide');

        // When - verification finds the new edit before writing the pins
        const failed = set(at, { apps: ['Zed'], autohide: false });
        const undone = run(at, undo);

        // Then - neither compensation nor undo reinstates the boolean
        expect([
            failed !== 0,
            undone !== 0,
            dockOf(at),
            existsSync(join(at, pending)),
        ]).toStrictEqual([true, true, live, true]);
    });

    test('a missing array blocks pin changes but allows a preference alone', () => {
        // Given - the live plist has no persistent-apps key
        const at = mac();
        marker(at, '.fake-dock', 'autohide:1\n');

        // When - the owner requests both keys, then just the boolean
        const failed = set(at, { apps: [], autohide: false });
        const after = [dockOf(at), recovery(at)];
        const changed = set(at, { autohide: false });

        // Then - the absent array was never replaced
        expect(failed).not.toBe(0);
        expect([after, changed, dockOf(at)]).toStrictEqual([
            ['autohide:1\n', []],
            0,
            'autohide:0\n',
        ]);
    });

    test('a copy whose checksum is missing is kept, and undo refuses', () => {
        // Given - a sum that holds only the written shape
        const at = mac();
        expect(set(at, { apps: ['Zed'] })).toBe(0);
        const file = '.config/dock-spwn/persistent-apps.sum';
        const [shape] = readFileSync(join(at, file), 'utf8').split('\n');
        marker(at, file, `${shape}\n`);
        const before = [dockOf(at), recovery(at)];

        // When - that installation is undone
        const exit = run(at, undo);

        // Then - the Dock and the evidence stay as they were
        expect(exit).not.toBe(0);
        expect([dockOf(at), recovery(at)]).toStrictEqual(before);
    });

    test('an interrupted first change blocks even a cleanup with no visible records', () => {
        // Given - the pending directory was created before publication started
        const at = mac();
        const original = dockOf(at);
        mkdirSync(join(at, pending), { recursive: true });

        // When - both operations arrive
        const failed = set(at, { apps: ['Zed'] });
        const refused = run(at, undo);

        // Then - neither consumes the interrupted transaction
        expect([
            failed !== 0,
            refused !== 0,
            existsSync(join(at, pending)),
            dockOf(at),
        ]).toStrictEqual([true, true, true, original]);
    });
});
