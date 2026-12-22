import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { endedWithin, homed, unmade } from '../__setup__/homes.ts';
import {
    cloned,
    dataOf,
    digestOf,
    doesOf,
    keptBy,
    openedOver,
    outcome,
    said,
    started,
} from './__setup__/fleet.ts';

afterAll(async () => {
    await unmade();
});

// value: a fleet of the proof: `@fleet/dev` names one plugin, `tool`, which apt installs.
const written: Readonly<Record<string, string>> = {
    'machinefiles/dev.yaml': `kind: machinefile
summary: 'A machine with the tool.'
plugins:
    - '@fleet/tool'
`,
    'plugins/tool.yaml': `kind: plugin
summary: 'A tool apt installs.'
app:
    install:
        apt: [tool]
`,
};

// value: the fleet written in a folder of its own, to be cloned as the owner's.
function toolFleet(): string {
    const folder = join(homed(), 'updated');
    for (const [path, text] of Object.entries(written)) {
        mkdirSync(join(folder, path, '..'), { recursive: true });
        writeFileSync(join(folder, path), text);
    }
    return folder;
}

// value: the guest's archive naming a newer version of a package, as a release of Ubuntu's updates does.
function archiveNames(state: string, name: string, version: string): void {
    const read: unknown = JSON.parse(readFileSync(state, 'utf8'));
    const held: unknown =
        typeof read === 'object' && read !== null ? Reflect.get(read, 'held') : undefined;
    if (!Array.isArray(held)) {
        throw new TypeError('the guest kept no list of what it holds');
    }
    held.push(`apt-archive:${name}@${version}`);
    writeFileSync(state, JSON.stringify(read));
}

// value: what a refusal printed with `--json` says: its code and its subject.
function refusalOf(stdout: string): readonly [string, string] {
    const read: unknown = JSON.parse(stdout);
    const error: unknown =
        typeof read === 'object' && read !== null ? Reflect.get(read, 'error') : undefined;
    const field = (name: string): string =>
        typeof error === 'object' && error !== null ? String(Reflect.get(error, name)) : '';
    return [field('code'), field('subject')];
}

// value: the refresh of apt's lists the carry runs first, as root, and the move of `tool` from 1.0 to the version the
// archive names now, as root, each as the update shows it: its words, then its command as root.
const refresh =
    "plugins: refresh the lists of apt: each version shown below was read from apt's archive when the plan was read, and one that moved since refuses the rest";
const moved = 'update tool (1.1) with apt for @fleet/tool';
const shownSteps = `${refresh} (as root: apt-get update -qq); plugins: ${moved} (as root: env -u LC_ALL LC_MESSAGES=C apt-get install -y -qq --no-remove --only-upgrade tool=1.1)`;

describe('updated', () => {
    // invariant: by day, `machinefile update` moves a recorded apt package its archive names a newer version of through
    // the key `plugins`' own update (ADR-027): the step is shown as an admin step inside the digest, and once that
    // digest is given back it runs through the plan's one authorization, as root in the guest by `sudo -n`, once, never
    // as the user; the record then keeps the new version, so a second update moves nothing and ends well.
    test('a recorded apt package its archive names a newer version of is shown as an admin step by machinefile update, and moved as root under its digest', async () => {
        // Given - an Ubuntu following @fleet/dev, applied with tool at 1.0, then its archive naming tool 1.1
        const { engine, place, state } = await openedOver('linux');
        const made = await started(place);
        const clone = cloned(homed(), toolFleet());
        const added = said(place, ['sources', 'add', 'fleet', '--clone', clone]);
        said(place, ['machinefile', 'follow', '@fleet/dev', '--on', 'dev']);
        const planned = said(place, ['machinefile', 'plan', '--on', 'dev', '--json']);
        const applied = said(place, [
            'machinefile',
            'apply',
            '--on',
            'dev',
            '--seen',
            digestOf(planned.stdout),
            '--yes',
            '--json',
        ]);
        archiveNames(state, 'tool', '1.1');
        const before = keptBy(state).ran.length;

        // When - the update is asked with no digest, then with the digest it showed, then once more
        const shown = said(place, ['machinefile', 'update', '--on', 'dev', '--yes', '--json']);
        const [code, subject] = refusalOf(shown.stdout);
        const digest = subject.split(',')[0] ?? '';
        const ran = said(place, [
            'machinefile',
            'update',
            '--on',
            'dev',
            '--seen',
            digest,
            '--yes',
            '--json',
        ]);
        const again = said(place, ['machinefile', 'update', '--on', 'dev', '--yes', '--json']);
        const guest = keptBy(state);
        await engine.stdin.end();
        const ended = await endedWithin(engine);

        // Then - the step shown as an admin step, run once as root in the guest and never as the user, tool at 1.1
        expect([made, outcome(added), outcome(applied), ended]).toStrictEqual([
            [true, true],
            [0, ''],
            [0, ''],
            0,
        ]);
        expect([outcome(shown)[0], code, subject]).toStrictEqual([
            2,
            'machinefile.unseen',
            `${digest}, the update of @fleet/dev on dev: ${shownSteps}`,
        ]);
        expect([outcome(ran), doesOf(ran.stdout)]).toStrictEqual([
            [0, ''],
            [refresh.slice('plugins: '.length), moved],
        ]);
        const runs = guest.ran.slice(before);
        expect([
            runs.filter((line) => line.startsWith('root: ')),
            runs.filter((line) => !line.startsWith('root: ') && line.includes('apt-get install')),
        ]).toStrictEqual([
            [
                'root: apt-get update -qq',
                'root: env -u LC_ALL LC_MESSAGES=C apt-get install -y -qq --no-remove --only-upgrade tool=1.1',
            ],
            [],
        ]);
        expect([
            guest.held.includes('apt-at:tool@1.1'),
            outcome(again),
            dataOf(again.stdout, 'steps'),
        ]).toStrictEqual([true, [0, ''], []]);
    }, 240_000);
});
