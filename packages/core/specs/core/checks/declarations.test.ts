import { settled } from '@spwn/test/double';
import { join } from 'node:path';

import { strict } from '../../../extension/strict.ts';
import { list, run } from '../../../machine/checks/contract/checks.ts';
import { library } from '../../../machine/overview/specs/overview/__setup__/library.ts';
import { lay } from '../__setup__/laid.ts';
import { fleet, released } from '../__setup__/machines.ts';
import type { Fleet } from '../__setup__/machines.ts';

const first = '2026-12-16T00:00:00.000Z';
const later = '2026-12-16T00:30:00.000Z';
const firewall = '/usr/libexec/ApplicationFirewall/socketfilterfw --getglobalstate';
const sip = 'csrutil status';
const reads = new Map([
    ['fdesetup status', 'FileVault is On.'],
    [firewall, 'Firewall is enabled. (State = 1)'],
    ['spctl --status', 'assessments enabled'],
    [sip, 'System Integrity Protection status: enabled.'],
]);
const base = "checks:\n    filevault: 'on'\n    gatekeeper: 'on'\n";
const dev = "extends: ./base.yaml\nchecks:\n    sip: 'on'\n";
const setting = "settings:\n    firewall: 'on'\n";

async function ask(on: Fleet, ...words: string[]): Promise<string> {
    const [exit, out, error] = await on.run(...words);
    if (exit !== 0) {
        throw new Error(error);
    }
    return out;
}

async function current(on: Fleet) {
    const raw = await ask(on, 'checks', 'list');
    const answer = strict(raw, list.answers);
    return answer.machines.find((machine) => machine.machine === 'dev');
}

async function read(on: Fleet, ...only: string[]) {
    const raw = await ask(on, 'checks', 'run', '--on', 'dev', ...only);
    return strict(raw, run.answers);
}

async function reachable(clock: () => Date, duringSip?: () => void) {
    const journal: string[] = [];
    const on = await fleet([{ name: 'dev', running: true }], {
        besides: () => library(),
        world: { clock: { now: clock } },
        guests: {
            answers: (_name, words) => {
                const line = words.join(' ');
                journal.push(line);
                if (line === sip) {
                    duringSip?.();
                }
                return { exit: 0, errors: '', output: reads.get(line) ?? '' };
            },
        },
    });
    const listed = async () => {
        const before = [...journal];
        const answer = await current(on);
        expect(journal).toStrictEqual(before);
        return answer;
    };
    return { on, journal, listed };
}

afterEach(settled);
describe('declarations', () => {
    afterEach(released);

    test('an edit filters inherited and local expectations before and after a partial run', async () => {
        // value: one clock dates the complete and partial runs.
        // Given - a reachable guest with inherited checks and an expected firewall state

        let at = first;
        const { on, journal, listed } = await reachable(() => new Date(at));
        const parent = join(on.project, 'base.yaml');
        const file = join(on.project, 'dev.yaml');
        lay(parent, base + setting);
        lay(file, dev);
        await ask(on, 'machinefile', 'follow', '--on', 'dev', 'dev.yaml');
        journal.length = 0;
        const full = await read(on);
        const initial = await listed();
        at = later;
        lay(parent, "checks:\n    filevault: 'off'\n    gatekeeper: 'on'\n");
        const before = await listed();
        await read(on, '--only', 'sip');
        const after = await listed();
        lay(parent, base + setting);
        const restored = await listed();

        // invariant: listing never executes a check and a partial run forgets obsolete rows.
        // Then - only the matching expectations retain observations and only SIP runs again

        expect(journal).toStrictEqual([...reads.keys(), sip]);
        expect([
            full.rows.length,
            initial?.rows.length,
            full.verdict.differ,
            full.verdict.unread,
        ]).toStrictEqual([4, 4, 0, 0]);
        expect(before?.observed).toStrictEqual({ gatekeeper: first, sip: first });
        expect(after?.observed).toStrictEqual({ gatekeeper: first, sip: later });
        expect(
            [before, after, restored].map((machine) => machine?.rows.map((row) => row.item)),
        ).toStrictEqual([
            ['gatekeeper', 'sip'],
            ['gatekeeper', 'sip'],
            ['gatekeeper', 'sip'],
        ]);
    });

    test.each([
        { keep: base, next: "checks:\n    gatekeeper: 'on'\n", items: ['gatekeeper'] },
        { keep: 'checks:\n', next: 'checks:\n', items: [] },
    ])('a mid-read edit keeps only $items', async ({ keep, next, items }) => {
        // Given - SIP changes its expected value while the guest answers
        let editing = false;
        const { on, journal, listed } = await reachable(
            () => new Date(editing ? later : first),
            () => {
                if (editing) {
                    lay(file, `${next}    sip: 'off'\n`);
                }
            },
        );
        const file = join(on.project, 'dev.yaml');
        const original = `${keep}    sip: 'on'\n`;
        lay(file, original);
        await ask(on, 'machinefile', 'follow', '--on', 'dev', 'dev.yaml');
        await read(on);
        journal.length = 0;
        editing = true;
        await read(on, '--only', 'sip');

        // Then - restoring the file cannot bring stale rows or their dates back
        const changed = await listed();
        lay(file, original);
        const restored = await listed();
        expect(journal).toStrictEqual([sip]);
        const dates = Object.fromEntries(items.map((item) => [item, first]));
        const expected = [[...items], dates, items.length === 0 ? undefined : later];
        const results = [changed, restored].map((result) => [
            result?.rows.map((row) => row.item),
            result?.observed,
            result?.at,
        ]);
        expect(results).toStrictEqual([expected, expected]);
    });

    test('removing a local check drops its unread count while retaining an inherited row', async () => {
        // value: both declarations initially yield unread rows.
        // Given - an in-place edit to the followed file itself

        const on = await fleet([{ name: 'dev', running: false }], { besides: () => library() });
        const file = join(on.project, 'dev.yaml');
        lay(join(on.project, 'base.yaml'), setting);
        lay(file, dev);
        await ask(on, 'machinefile', 'follow', '--on', 'dev', 'dev.yaml');
        const full = await read(on);
        lay(file, 'extends: ./base.yaml\n');
        const before = await current(on);
        await read(on, '--only', 'firewall');
        const after = await current(on);
        lay(file, dev);
        const restored = await current(on);

        // invariant: counts and dates are based on the same surviving rows.
        // Then - only the inherited firewall observation counts, including after the file is restored

        expect(full.verdict.unread).toBe(2);
        const machines = [before, after, restored];
        const verdict = { differ: 0, says: '1 not read', unread: 1 };
        expect(machines.map((machine) => machine?.verdict)).toStrictEqual([
            verdict,
            verdict,
            verdict,
        ]);
        expect(machines.map((machine) => machine?.rows.map((row) => row.item))).toStrictEqual([
            ['firewall'],
            ['firewall'],
            ['firewall'],
        ]);
    });

    test('an unresolved file and one with no remaining checks show no observations', async () => {
        // value: the first result is complete.
        // Given - the file becomes unreadable, then stops expecting any checks

        let now = Date.parse(first);
        // invariant: a list is read again once its answer is two seconds old, and no act says a file changed.
        const clock = { now: () => new Date((now += 3000)) };
        const on = await fleet([{ name: 'dev', running: false }], {
            besides: () => library(),
            world: { clock },
        });
        const file = join(on.project, 'dev.yaml');
        lay(file, base);
        await ask(on, 'machinefile', 'follow', '--on', 'dev', 'dev.yaml');
        await read(on);
        lay(file, 'extends: ./missing.yaml\n');
        const unavailable = await current(on);
        lay(file, 'checks: {}\n');
        const empty = await current(on);
        lay(file, base);
        const restored = await current(on);

        // invariant: a listing cannot mutate the observations it filters.
        // Then - only the restored declarations match

        expect([unavailable?.at, empty?.at]).toStrictEqual([undefined, undefined]);
        expect([unavailable?.rows, empty?.rows, restored?.rows.length]).toStrictEqual([[], [], 2]);
    });

    test('a recreated machine starts empty even when it follows the same file', async () => {
        // value: the two creations share a display name.
        // Given - a guest with a complete result and an image for a replacement

        const on = await fleet(
            [
                { name: 'dev', running: false, whole: true },
                { name: 'base', recorded: false, running: false, whole: true },
            ],
            { besides: () => library(), guests: { registry: 'base', resizes: true } },
        );
        lay(join(on.project, 'dev.yaml'), base);
        const follow = ['machinefile', 'follow', '--on', 'dev', 'dev.yaml'];
        await ask(on, ...follow);
        const full = await read(on);
        await ask(on, 'machines', 'delete', 'dev', '--confirm', 'dev');
        await ask(on, 'machines', 'create', 'dev', '--image', 'base');
        await ask(on, ...follow);
        const before = await current(on);
        await read(on, '--only', 'filevault');
        const after = await current(on);

        // invariant: a creation never inherits another creation's rows.
        // Then - the first partial read stands alone

        expect(full.rows).toHaveLength(2);
        expect([before?.rows, before?.at, before?.observed]).toStrictEqual([[], undefined, {}]);
        expect(after?.rows.map((row) => row.item)).toStrictEqual(['filevault']);
    });
});
