import { newMachine } from '@spwn/core/engine/extensiontest';
import type { Machine } from '@spwn/core/engine/extensiontest';
import { changed, mountedIn } from '@spwn/core/extension';
import type { Extension, Home, Mode } from '@spwn/core/extension';
import { settled } from '@spwn/test/double';
import { symlinkSync } from 'node:fs';
import { join } from 'node:path';

import {
    asleep,
    broken,
    brokenLeaving,
    cleared,
    homed,
    homedWith,
    laid,
    leaving,
    mac,
    npmHome,
    scratch,
    set,
    unborn,
    unmadeMachine,
} from '../../../__tests__/storage/homes.ts';
import { rebuilt } from '../../../contract/acts.ts';
import { replaced, untold } from '../../../contract/storage.ts';
import { storage } from '../../../extension.ts';
import { clearing } from '../../../internal/domain/clearing.ts';

const npm = '.npm/_cacache';
const xcode = 'Library/Developer/Xcode/DerivedData';

const half =
    'Filesystem 1024-blocks    Used Available Capacity Mounted on\n/dev/disk1   10485760 5242880   5242880      50% /\n';

// value: a home whose `.npm` is a link to a folder outside it, which holds what the link would lose.
function linked(e: Extension): Machine {
    const outside = laid({ '_cacache/index': 'elsewhere' });
    const root = laid({ '.npmrc': 'registry=https://registry.npmjs.org/\n' });
    symlinkSync(outside, join(root, '.npm'));
    return newMachine(mac, e).homed(root);
}

type Outcome = {
    readonly outcome: string;
    readonly on: Machine;
    readonly args: readonly string[];
    readonly said: readonly [number, string, string];
};

// invariant: an outcome is named by the call and how it ended: done when it answered, `confirmation.needed` for any
// word asked, and the code of its refusal otherwise.
function outcome(
    on: Machine,
    words: readonly string[],
    said: readonly [number, string, string],
): Outcome {
    const [verb = ''] = words;
    return { args: ['storage', ...words], on, outcome: `storage.${verb} ${ended(said)}`, said };
}

function ended(said: readonly [number, string, string]): string {
    const [exit, , refused] = said;
    if (exit === 0) {
        return 'done';
    }
    if (refused.startsWith('confirmation.')) {
        return 'confirmation.needed';
    }
    const [code = ''] = refused.split(':');
    return code;
}

const erase = ['erase', '--on', mac, 'npm', '--confirm', 'npm'];

const move = ['move', '--on', mac, 'npm', '--confirm', 'npm'];

const home = '/home/admin';

// value: a machine told what its disk holds, the home it names, and that neither cache is there.
function shownOn(e: Extension): Machine {
    const gone = (folder: string) => ({
        errors: `du: cannot access '${home}/${folder}': No such file or directory\n`,
        output: '',
    });
    return newMachine('dev', e, 'linux')
        .answer(
            'Filesystem     1024-blocks      Used Available Capacity Mounted on\n/dev/vda1         30298176   4862140  25436036      17% /\n',
            0,
            'df',
            '-Pk',
            '/',
        )
        .answer(`${home}\n`, 0, 'printenv', 'HOME')
        .answer(gone(xcode), 1, '/usr/bin/du', '-skPx', `${home}/${xcode}`)
        .answer(gone(npm), 1, '/usr/bin/du', '-skPx', `${home}/${npm}`)
        .answer(gone('.cache'), 1, '/usr/bin/du', '-skPx', `${home}/.cache`);
}

// value: a machine that lets go every folder a free names, `.cache` ending as given.
function swept(name: string, e: Extension, cache = 0): Machine {
    const machine = newMachine(name, e, 'linux').answer(`${home}\n`, 0, 'printenv', 'HOME');
    for (const folder of rebuilt) {
        machine.answer('', folder === '.cache' ? cache : 0, ...clearing(home, folder));
    }
    return machine;
}

function reads(e: Extension): readonly Outcome[] {
    const freed = swept('dev', e).answer(half, 0, 'df', '-Pk', '/');
    const all = rebuilt.map((folder) => `${home}/${folder}`);
    return [
        outcome(
            shownOn(e),
            ['show', '--on', 'dev'],
            [
                0,
                '{"machine":"dev","used":4748,"free":24839,"images":0,"rebuilt":[],"unread":[],"volume":"/dev/vda1"}\n',
                '',
            ],
        ),
        outcome(
            newMachine('off', e, 'linux').unplug(),
            ['show', '--on', 'off'],
            [1, '', 'storage.unreadable: off: the machine does not answer'],
        ),
        outcome(
            unmadeMachine(e, ''),
            ['show', '--on', 'dev'],
            [2, '', 'storage.machine-unmade: dev'],
        ),
        outcome(
            unmadeMachine(e, ''),
            ['free', '--on', 'dev', '--yes'],
            [2, '', 'storage.machine-unmade: dev'],
        ),
        outcome(
            unmadeMachine(e, 'linux', 'stopped'),
            ['show', '--on', 'dev'],
            [2, '', 'storage.machine-off: dev'],
        ),
        outcome(
            unmadeMachine(e, 'linux', 'stopped'),
            ['free', '--on', 'dev', '--yes'],
            [2, '', 'storage.machine-off: dev'],
        ),
        outcome(
            freed,
            ['free', '--on', 'dev'],
            [
                2,
                '',
                'confirmation.needed: everything in Library/Developer/Xcode/DerivedData, .npm/_cacache, .cache of the home, which its tools fetch or build again; every program of the user shares .cache; close what uses it first; Spwn cannot tell whether a program is using Library/Developer/Xcode/DerivedData, .npm/_cacache, .cache',
            ],
        ),
        outcome(
            freed,
            ['free', '--on', 'dev', '--yes'],
            [0, '{"machine":"dev","free":5120}\n', ''],
        ),
        outcome(
            swept('mounted', e, mountedIn),
            ['free', '--on', 'mounted', '--yes'],
            [
                1,
                '',
                `storage.not-freed: mounted: not cleared whole: ${home}/.cache (something is mounted in it); gone: ${home}/${xcode}, ${home}/${npm}`,
            ],
        ),
        outcome(
            newMachine('held', e, 'linux').answer(`${home}\n`, 0, 'printenv', 'HOME'),
            ['free', '--on', 'held', '--yes'],
            [
                1,
                '',
                `storage.not-freed: held: not cleared whole: ${all.map((path) => `${path} (exit 127)`).join(', ')}; nothing else is gone`,
            ],
        ),
        outcome(
            newMachine(mac, e),
            ['free', '--on', mac, '--yes'],
            [
                2,
                '',
                "storage.home-cache: This Mac: the home's .cache holds the caches of every program of its owner",
            ],
        ),
        outcome(
            swept('mute', e),
            ['free', '--on', 'mute', '--yes'],
            [
                1,
                '',
                `storage.unreadable: mute: gone: ${all.join(', ')}; the space free after is not known: storage.unreadable: mute: \`df\` answered exit 127`,
            ],
        ),
    ];
}

// value: a machine that is stopped, and one not made yet.
type Resting = { readonly making: Machine; readonly stopped: Machine };

// value: a home whose disk ignores case and holds npm's folder in capitals.
function respelled(): Partial<Home> {
    return {
        identity: async () => await Promise.resolve({ is: '', spelled: '.NPM', sure: true }),
    };
}

function erases(e: Extension, { making, stopped }: Resting): readonly Outcome[] {
    return [
        outcome(homed(e, npmHome), erase, [
            0,
            '{"machine":"This Mac","plugin":"npm","erased":[".npm"]}\n',
            '',
        ]),
        outcome(
            homed(e, npmHome),
            ['erase', '--on', mac, 'npm'],
            [
                2,
                '',
                'confirmation.name-needed: what npm keeps in the home, which nothing rebuilds: .npm',
            ],
        ),
        outcome(
            homed(e, npmHome),
            ['erase', '--on', mac, 'docker', '--confirm', 'docker'],
            [2, '', 'storage.no-data: docker'],
        ),
        outcome(linked(e), erase, [2, '', 'storage.linked: .npm: system.link: .npm']),
        outcome(stopped, erase, [2, '', `storage.machine-off: ${mac}`]),
        outcome(making, erase, [2, '', `storage.machine-unmade: ${mac}`]),
        outcome(
            newMachine('dev', e),
            ['erase', '--on', 'dev', 'npm', '--confirm', 'npm'],
            [2, '', 'storage.no-home: dev: extension.no-home: dev'],
        ),
        outcome(broken(e, npmHome), erase, [1, '', 'storage.not-erased: .npm: the disk is gone']),
    ];
}

function moves(e: Extension, { making, stopped }: Resting): readonly Outcome[] {
    return [
        outcome(leaving(e, npmHome), move, [
            0,
            '{"machine":"This Mac","plugin":"npm","from":".npm","to":".cache/npm"}\n',
            '',
        ]),
        outcome(
            leaving(e, npmHome),
            ['move', '--on', mac, 'npm'],
            [
                2,
                '',
                'confirmation.name-needed: the folder npm left in the home, each file copied, checked and only then removed: .npm, to where npm says it keeps it now',
            ],
        ),
        outcome(homed(e, npmHome), move, [
            2,
            '',
            'storage.not-misplaced: .npm: npm keeps it there',
        ]),
        outcome(linked(e), move, [2, '', 'storage.linked: .npm: system.link: .npm']),
        outcome(stopped, move, [2, '', `storage.machine-off: ${mac}`]),
        outcome(making, move, [2, '', `storage.machine-unmade: ${mac}`]),
        outcome(
            newMachine('dev', e),
            ['move', '--on', 'dev', 'npm', '--confirm', 'npm'],
            [2, '', 'storage.no-home: dev: extension.no-home: dev'],
        ),
        outcome(homed(e, set(npmHome, 'cache/npm')), move, [
            1,
            '',
            'storage.unsaid: npm: .npmrc sets cache to no path below the home',
        ]),
        outcome(
            leaving(e, { '.cache/npm/_logs/b.log': 'kept', '.npm/_cacache/index': 'index' }),
            move,
            [2, '', 'storage.held: .cache/npm'],
        ),
        outcome(brokenLeaving(e, npmHome), move, [
            1,
            '',
            'storage.not-moved: .npm: the disk is gone',
        ]),
    ];
}

// value: what of a call's declared outcomes no outcome proves: its success, its question when it asks one, and each
// failure of its own it declares, but for those `shown` proves on the wire: the one that answers a mark, which a command
// line never gives back, and the two of a folder no mark tells or another took the place of.
const provedOnTheWire: ReadonlySet<Mode> = new Set([changed, replaced, untold]);

function unproven(e: Extension, on: Machine, proven: ReadonlySet<string>): readonly string[] {
    return (e.calls ?? []).flatMap((call) => {
        const meta = call(on).meta();
        const owed = [
            `${meta.name} done`,
            ...(meta.confirms ? [`${meta.name} confirmation.needed`] : []),
            ...meta.errors
                .filter((mode) => !provedOnTheWire.has(mode))
                .map((mode) => `${meta.name} ${mode.code}`),
        ];
        return owed.filter((named) => !proven.has(named));
    });
}

const there = process.cwd();

describe('outcomes', () => {
    afterEach(settled);

    afterAll(() => {
        process.chdir(there);
        cleared();
    });

    test('testEveryDeclaredOutcomeOfStorage: every declared outcome of the four calls, once, through the command the core derives', async () => {
        // Given - machines that read, free, erase and move each way the calls declare, from an empty project folder
        process.chdir(scratch());
        const e = storage();
        const lab = newMachine('lab', e);
        const opened = await homedWith(e, laid(npmHome), asleep);
        const born = await homedWith(e, laid(npmHome), unborn);
        const resting = { making: born.hosted(), stopped: opened.hosted() };
        const other = await homedWith(e, laid(npmHome), respelled);
        const outcomes = [
            ...reads(e),
            ...erases(e, resting),
            outcome(other, erase, [2, '', 'storage.other-spelling: found .NPM, expected .npm']),
            ...moves(e, resting),
        ];

        // When - each is commanded
        const told: (readonly [string, readonly [number, string, string]])[] = [];
        for (const one of outcomes) {
            told.push([one.outcome, await one.on.command(...one.args)]);
        }

        // Then - each answers its exact streams, a machine nobody asked ran nothing, and every declared outcome is proved
        expect(told).toStrictEqual(outcomes.map((one) => [one.outcome, one.said]));
        expect(lab.ran).toStrictEqual([]);
        const proven = new Set(outcomes.map((one) => one.outcome));
        expect(unproven(e, lab, proven)).toStrictEqual([]);
    });
});
