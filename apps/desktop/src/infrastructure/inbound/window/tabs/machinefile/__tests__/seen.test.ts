import { describe, expect, test } from 'vitest';

import type { Pending } from '../../../../../../application/fleet/read.ts';
import { libraryOf } from '../../../../../outbound/engine/fleet/documents.ts';
import { rowVerb } from '../fixes.ts';
import { seenOf } from '../seen.ts';
import type { Setting } from '../seen.ts';
import { fixture, joinedOf, unread } from './joined.ts';

const names = (settings: readonly Setting[]): readonly string[] => settings.map((one) => one.name);

describe('seen', () => {
    test.each([
        [undefined, /^Can't check · last checked [\d:]+$/u],
        [
            'The machine does not answer',
            /^Can't check · The machine does not answer · last checked/u,
        ],
    ])('what could not be checked for the reason %s says it once', (why, line) => {
        // Given - a machine none of whose checks could be read
        const seen = seenOf(unread('tmp-desktop7-build', () => why));
        const rows = seen.areas.flatMap((area) => [...area.open, ...area.folded]);
        const said = rows.flatMap(({ check }) => (check.kind === 'unread' ? [check.said] : []));

        // Then - the line above the rows says it, and each row only that it could not
        expect('said' in seen.line ? seen.line.said : '').toMatch(line);
        expect([...new Set(said)]).toStrictEqual(["Can't check"]);
    });

    test('checks left unread for several reasons each say their own', () => {
        // Given - as many reasons as checks
        const seen = seenOf(unread('tmp-desktop7-build', (at) => `Reason ${at}`));
        const [first] = seen.areas.flatMap((area) => area.open);

        // Then - the line keeps to the date
        expect('said' in seen.line ? seen.line.said : '').not.toContain('Reason');
        expect(JSON.stringify(first?.check)).toContain('Reason');
    });

    test('a failed check suggesting Rebuild offers only the reason it is disabled', () => {
        // Given - a local guest and an encryption check that asks for a rebuild
        const view = joinedOf('domekitchen-linux');
        const verb = rowVerb(
            {
                area: 'Security',
                at: view.now,
                check: 'cryptsetup status',
                fix: { verb: 'Rebuild' },
                have: 'Off',
                id: 'encryption',
                name: 'Disk encryption',
                state: 'fail',
                want: 'On',
            },
            view,
        );
        // Then - there is no act for the button to dispatch
        expect(verb).toStrictEqual({
            kind: 'unavailable',
            label: 'Rebuild…',
            reason: 'Not available yet.',
        });
    });

    test("the Mac mini's ring says 8 of 9 checked 2 min ago, amber for its one failing setting", () => {
        // Given - the Mac mini as the fixture reads it
        const seen = seenOf(joinedOf('mac-mini'));

        // Then - the ring line counts the passing checks of those read
        expect(seen.line).toMatchObject({
            at: '2\u202Fmin ago',
            failing: true,
            kind: 'ring',
            pass: 8,
            total: 9,
        });
        expect(seen.change).toBe(false);
        expect(seen.checkNow).toStrictEqual({ label: 'Check now', off: false });
    });

    test('the ring line keeps its figures and says only that it is read again, or why it could not be', () => {
        // Given - the Mac mini read once, being read again, then not answering
        const { machinefile, ...view } = joinedOf('mac-mini');
        if (machinefile.kind !== 'read') {
            throw new Error('missing Machinefile');
        }
        const again = (refresh: Pending) =>
            seenOf({ ...view, machinefile: { ...machinefile, kept: true, refresh } });
        const waiting = again({ acting: 'Reading it again.', kind: 'waiting' });
        const failed = again({ kind: 'unread', said: 'It did not answer.' });

        // Then - the figures stay with their age, which is not said twice
        expect(waiting).toMatchObject({ line: { pass: 8 }, reread: 'Reading it again.' });
        expect(waiting.kept).toBeUndefined();
        expect(failed).toMatchObject({ line: { pass: 8 }, reread: 'It did not answer.' });
    });

    test('passing settings of the Machinefile fold into their area, failing ones stay open', () => {
        // Given - the Mac mini's areas
        const [security, system] = seenOf(joinedOf('mac-mini')).areas;

        // Then - Security folds whole, System keeps the failing Free disk open
        expect(security?.title).toBe('Security');
        expect(names(security?.open ?? [])).toStrictEqual([]);
        expect(names(security?.folded ?? [])).toStrictEqual([
            'FileVault',
            'Firewall',
            'Remote login',
            'Gatekeeper',
        ]);
        expect(names(system?.open ?? [])).toStrictEqual(['Free disk']);
        expect(names(system?.folded ?? [])).toStrictEqual(['macOS updates', 'Stays awake']);
    });

    test('a failing setting says what it read and how it is met, with the need that frees the space', () => {
        // Given - Free disk on the Mac mini
        const free = seenOf(joinedOf('mac-mini')).areas[1]?.open[0];

        // Then - "Failed · 14% free", Free space… with the need's own call, and where it is declared
        expect(free?.check).toStrictEqual({ kind: 'fail', read: '14% free' });
        expect(free?.origin).toStrictEqual({ glyph: 'file', label: 'From its Machinefile' });
        expect(free?.verb).toMatchObject({
            call: {
                inputs: { device: 'mac-mini', image: 'macos-sequoia-base', leftovers: 'yes' },
                name: 'storage.free',
            },
            label: 'Free space…',
        });
        expect(free?.detail.declared).toMatch(/:16$/u);
        expect(free?.detail.again).toStrictEqual({
            inputs: { machine: 'mac-mini', only: 'diskfree' },
            name: 'checks.run',
            windowCheck: free?.name,
        });
    });

    test('programs that differ show their versions and an Apply or Keep choice, hand-installed ones apart', () => {
        // Given - domekitchen-macos, where Node is behind and xcodes is missing, with Node kept
        const seen = seenOf({ ...joinedOf('domekitchen-macos'), chosen: { Node: false } });
        const programs = seen.areas.find((one) => one.title === 'Programs');

        // Then - each differing program is a diff with its choice, counted, and ripgrep is apart
        expect(programs?.open.map((one) => one.value)).toStrictEqual([
            { have: '24.10', kind: 'diff', want: '24.11.1' },
            { have: 'missing', kind: 'diff', want: '1.6' },
        ]);
        expect(programs?.open[0]?.verb).toStrictEqual({ kind: 'pick', name: 'Node' });
        expect(programs?.chosen).toBe('2 differences · 1 chosen');
        expect(programs?.extras).toStrictEqual([{ have: '14.1', name: 'ripgrep' }]);
        expect(seen.change).toBe(true);
    });

    test('the tab says "Checking…" until machinefile.list answers, and Check now waits', () => {
        // Given - the Machinefile not answered yet
        const seen = seenOf({ ...joinedOf('mac-mini'), machinefile: { kind: 'waiting' } });

        // Then - no area, the line checking
        expect(seen.line).toStrictEqual({ kind: 'checking' });
        expect(seen.areas).toStrictEqual([]);
        expect(seen.checkNow.off).toBe(true);
    });

    test('checks the source does not serve are unmeasured, never drawn from the fixture', () => {
        // Given - the engine-shaped source, which serves whether it matches but no checks
        const seen = seenOf(joinedOf('mac-mini', fixture('unserved')));

        // Then - a dash and the match, no area, no technical detail
        expect(seen.line).toStrictEqual({
            kind: 'unmeasured',
            said: 'Differs from its Machinefile',
        });
        expect(seen.areas).toStrictEqual([]);
        expect(seen.technical).toBeUndefined();
    });

    test('a read that failed says it in words with its repair, never the engine sentence alone', () => {
        // Given - machinefile.list refused, for a machine and for a device
        const refused = { kind: 'unread', said: 'this host has no machine of that name' } as const;
        const machine = seenOf({ ...joinedOf('web-server'), machinefile: refused });
        const device = seenOf({ ...joinedOf('mac-mini'), machinefile: refused });

        // Then - both say it could not be read, the engine's reason, and the repair; the device is named as such
        expect(machine.line).toStrictEqual({
            kind: 'refused',
            said: 'Its Machinefile could not be read (this host has no machine of that name). Check now asks again.',
        });
        expect(device.line).toStrictEqual({
            kind: 'refused',
            said: "This device's Machinefile could not be read (this host has no machine of that name). Check now asks again.",
        });
    });

    test('a check is named by its title in the Library, and by its short name in its detail', () => {
        // Given - two checks as an engine names them, one of which the Library titles
        const view = joinedOf('mac-mini');
        if (view.machinefile.kind !== 'read') {
            throw new Error('missing Machinefile');
        }
        const files = [{ name: '@spwn/clock-synced', summary: 'The clock.', title: 'Clock check' }];
        const sources = [{ source: 'spwn', kinds: [{ kind: 'plugin', files }] }];
        const value = ['clock-synced', 'browser-ready'].map((id) => ({
            area: 'Settings',
            at: view.now,
            check: id,
            fix: { where: 'Machinefile' },
            have: 'off',
            id,
            name: id,
            state: 'fail' as const,
            want: 'on',
        }));
        const machinefile = {
            ...view.machinefile,
            value: { ...view.machinefile.value, checks: value },
        };
        const { areas } = seenOf({ ...view, library: libraryOf({ sources }) ?? [], machinefile });

        // Then - the title on its row, the short name in the detail, and each asked again by its id
        expect(areas[0]?.open.map((one) => [one.name, one.detail.how])).toStrictEqual([
            ['Clock check', 'clock-synced'],
            ['Browser check', 'browser-ready'],
        ]);
        expect(areas[0]?.open.map((one) => [one.verb?.kind, one.detail.verb])).toStrictEqual([
            ['place', undefined],
            ['place', undefined],
        ]);
        expect(areas[0]?.open[0]?.detail.again).toStrictEqual({
            inputs: { machine: 'mac-mini', only: 'clock-synced' },
            name: 'checks.run',
            windowCheck: 'Clock check',
        });
    });
});
