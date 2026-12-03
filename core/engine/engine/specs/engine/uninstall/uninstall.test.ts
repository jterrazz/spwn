import {
    lstatSync,
    mkdirSync,
    mkdtempSync,
    readdirSync,
    readFileSync,
    readlinkSync,
    realpathSync,
    rmSync,
    symlinkSync,
    writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

import { Program } from '../../../../../kernel/command/command.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { hold } from '../../../../../kernel/secret/value.ts';
import { createSystem, realKernel } from '../../../../system/composition.ts';
import type { Files } from '../../../../system/contract/files.ts';
import type { Command, Ran, Runner } from '../../../../system/contract/local.ts';
import { Keychain } from '../../../../vault/specs/vault/__setup__/keychain.adapter.ts';
import { compose, loginOf, over } from '../../../composition.ts';
import type { Spaces, World } from '../../../composition.ts';

const context = background();
const encoder = new TextEncoder();
const program = 'Contents/MacOS/spwn-next';
const app = 'Spwn Next.app';
const started = { pid: 0, since: '', socket: '' };
const system = createSystem(
    realKernel((exit) => {
        throw new Error('the process was asked to end', { cause: exit });
    }),
);
const closed = { answers: () => false };
const open = { answers: () => true };
const made: string[] = [];

afterEach(() => {
    for (const folder of made.splice(0)) {
        rmSync(folder, { force: true, recursive: true });
    }
});

// value: a folder of the proof's own, resolved, holding a home, a folder of the apps, and the state the door of the
// proof is opened with, beside them and never in the home.
function scratch(): { readonly apps: string; readonly home: string; readonly root: string } {
    const root = realpathSync(mkdtempSync(join(tmpdir(), 'engine-uninstall-')));
    made.push(root);
    for (const one of ['home', 'apps', 'state']) {
        mkdirSync(join(root, one), { mode: 0o700 });
    }
    return { apps: join(root, 'apps'), home: join(root, 'home'), root };
}

function lay(at: string, data = 'laid', mode = 0o600): void {
    mkdirSync(dirname(at), { mode: 0o700, recursive: true });
    writeFileSync(at, data, { mode });
}

async function doorOn(root: string, folder: string): Promise<Files> {
    const told = await system.opened(join(root, 'state'), root);
    if ('refused' in told) {
        throw new Error(told.refused);
    }
    return await told.local.files(folder);
}

// value: a Mac where Spwn is installed: its app beside another app, and in the home the link the installer made to the
// program in the app, two links of another program beside it, that program's state, Spwn's state, caches, disks and
// the owner's preferences.
function uninstallable(at = '/Applications'): ReturnType<typeof scratch> {
    const place = scratch();
    lay(join(place.apps, app, program), '1.0.0', 0o755);
    lay(join(place.apps, 'Other.app/Contents/Info.plist'), 'theirs', 0o644);
    mkdirSync(join(place.home, '.local/bin'), { recursive: true });
    symlinkSync(`${at}/${app}/${program}`, join(place.home, '.local/bin/spwn-next'));
    symlinkSync('/opt/other/bin/other', join(place.home, '.local/bin/other'));
    symlinkSync('/opt/other/bin/tool', join(place.home, '.local/bin/tool'));
    lay(join(place.home, '.local/state/spwn-next/logs/engine.log'), 'line');
    lay(join(place.home, '.local/state/spwn-next/memory.db'), 'rows');
    lay(join(place.home, '.local/state/other/kept'), "another program's");
    lay(join(place.home, '.local/share/spwn-next/vms/dev/disk.img'), 'disk');
    return place;
}

// value: the keychain of a Mac as the vault reaches it, where Spwn's vault kept two items, beside an item another
// program keeps under its own service.
async function kept(): Promise<Keychain> {
    const keys = new Keychain();
    keys.others.set('com.other', new Map([['token', encoder.encode('theirs')]]));
    for (const item of ['vault.head', 'vault.github']) {
        await keys.keep(context, item, hold(item, encoder.encode(`value of ${item}`)));
    }
    return keys;
}

function untouched(keys: Keychain): boolean {
    const others = keys.others.get('com.other');
    return (
        keys.others.size === 1 &&
        others?.size === 1 &&
        new TextDecoder().decode(others.get('token')) === 'theirs'
    );
}

type Told = (...args: readonly string[]) => Promise<readonly [number, string, string]>;

function toldOf(world: World, spaces?: Spaces): Told {
    const core = spaces === undefined ? compose(world) : over(world, spaces);
    const told = new Program({ calls: core.calls, name: 'spwn' });
    return async (...args) => {
        const [exit, answered, refused] = await told.told(context, args);
        return [exit, answered.trim(), refused.trim()] as const;
    };
}

// value: the command line of an engine whose home and apps are folders of the proof: the app at `/Applications` unless
// said, the doors handed, the process and the keychain as the proof says.
async function uninstalling(
    place: ReturnType<typeof scratch>,
    given: {
        readonly apps?: Files;
        readonly at?: string;
        readonly keys?: Keychain;
        readonly process?: World['process'];
    },
): Promise<Told> {
    const apps = given.apps ?? (await doorOn(place.root, place.apps));
    return toldOf({
        home: { files: async () => await doorOn(place.root, place.home), path: place.home },
        install: { app, apps, at: given.at ?? '/Applications', program },
        process: given.process ?? closed,
        started,
        ...(given.keys === undefined ? {} : { keychain: given.keys }),
    });
}

function names(folder: string): readonly string[] {
    try {
        return readdirSync(folder).toSorted();
    } catch {
        return [];
    }
}

// value: what a folder holds, entry by entry below it: a folder by its mode, a file by its mode and bytes, a link by
// its target.
function heldIn(root: string): ReadonlyMap<string, string> {
    const seen = new Map<string, string>();
    for (const entry of readdirSync(root, { recursive: true, withFileTypes: true })) {
        const path = join(entry.parentPath, entry.name);
        const name = path.slice(root.length + 1);
        const stat = lstatSync(path);
        if (stat.isSymbolicLink()) {
            seen.set(name, `link ${readlinkSync(path)}`);
        } else if (stat.isDirectory()) {
            seen.set(name, `folder ${stat.mode.toString(8)}`);
        } else {
            seen.set(name, `file ${stat.mode.toString(8)} ${readFileSync(path, 'utf8')}`);
        }
    }
    return seen;
}

function without(
    seen: ReadonlyMap<string, string>,
    ...own: readonly string[]
): ReadonlyMap<string, string> {
    return new Map(
        [...seen].filter(
            ([name]) => !own.some((one) => name === one || name.startsWith(`${one}/`)),
        ),
    );
}

// value: a door on the folder of the apps that refuses to discard anything, as one the program cannot write.
function refusingDiscard(files: Files): Files {
    return {
        ...files,
        discard: async () => {
            await Promise.reject(new Error('the folder of the apps is not yours to write'));
        },
    };
}

// value: the programs of this Mac as a proof answers them: `security`, whose answers the proof gives, each command
// kept as it was asked.
class Programs implements Runner {
    readonly asked: Command[] = [];
    readonly #answer: (command: Command) => Ran;

    constructor(answer: (command: Command) => Ran = () => ({ errors: '', exit: 0, output: '' })) {
        this.#answer = answer;
    }

    async run(_context: unknown, command: Command): Promise<Ran> {
        this.asked.push(command);
        return await Promise.resolve(this.#answer(command));
    }
}

const disksLeft = (home: string): string =>
    `{"path":"${home}/.local/share/spwn-next","why":"the disks of your machines and what they hold; remove it by hand once you no longer want them"}`;

describe('uninstall', () => {
    test('testAnUninstallWhileSpwnIsOpenTakesNothing: an uninstall while Spwn is open takes nothing away', async () => {
        // Given - Spwn installed and open
        const place = uninstallable();
        const keys = await kept();
        const told = await uninstalling(place, { keys, process: open });

        // When - it is uninstalled with its word
        const [exit, , refused] = await told('engine', 'uninstall', '--confirm', 'uninstall');

        // Then - it is refused as open, and the apps, the commands and the keychain are as they were
        expect(exit).not.toBe(0);
        expect(refused).toContain('engine.still-open');
        expect([names(place.apps), names(join(place.home, '.local/bin'))]).toStrictEqual([
            ['Other.app', app],
            ['other', 'spwn-next', 'tool'],
        ]);
        expect([keys.items().length, untouched(keys)]).toStrictEqual([2, true]);
    });

    test('testAnUninstallWhileSpwnIsOpenTakesNothing: with no process said, the program is the engine that answers, and refuses', async () => {
        // Given - Spwn installed, composed with no process
        const place = uninstallable();
        const told = toldOf({
            home: { files: async () => await doorOn(place.root, place.home), path: place.home },
            install: {
                app,
                apps: await doorOn(place.root, place.apps),
                at: '/Applications',
                program,
            },
            started,
        });

        // When - it is uninstalled with its word
        const [, , refused] = await told('engine', 'uninstall', '--confirm', 'uninstall');

        // Then - it is refused as open, and the app is there
        expect(refused).toContain('engine.still-open');
        expect(names(place.apps)).toStrictEqual(['Other.app', app]);
    });

    test('testAnUninstallIsConfirmedByItsWordTypedAgain: --yes is no word for it, and no word or another word takes nothing away', async () => {
        // Given - Spwn installed and closed
        const place = uninstallable();
        const told = await uninstalling(place, { keys: await kept() });

        // When - it is asked with --yes, with no word, with another word, then with its own
        const refusals = [
            await told('uninstall', '--yes'),
            await told('uninstall'),
            await told('uninstall', '--confirm', 'reset'),
        ].map(([exit, , refused]) => [exit, refused]);
        const before = names(place.apps);
        const [exit] = await told('uninstall', '--confirm', 'uninstall');

        // Then - each refusal took nothing, and the word took the app
        expect(refusals).toStrictEqual([
            [2, 'command.bad-usage: spwn engine uninstall [--plan] [--confirm uninstall] [--json]'],
            [
                2,
                'confirmation.word-needed: uninstall: the app of Spwn, its command on PATH, and what it keeps on this Mac: its memory, its log and its items in the keychain',
            ],
            [2, 'confirmation.mismatch: reset'],
        ]);
        expect([before, exit, names(place.apps)]).toStrictEqual([
            ['Other.app', app],
            0,
            ['Other.app'],
        ]);
    });

    test('testAnUninstallLeavesNothingButWhatIsNotItsOwn: it takes its link, state, app and keychain items, and nothing else; run again it finds nothing', async () => {
        // Given - Spwn installed and closed, beside another program
        const place = uninstallable();
        const keys = await kept();
        const told = await uninstalling(place, { keys });

        // When - it is uninstalled, then uninstalled again
        const [exit, answered] = await told('engine', 'uninstall', '--confirm', 'uninstall');
        const [again, answeredAgain] = await told('engine', 'uninstall', '--confirm', 'uninstall');

        // Then - it took its own parts alone and said the disks; run again it took nothing
        expect([exit, answered]).toStrictEqual([
            0,
            `{"removed":["${place.home}/.local/bin/spwn-next","${place.home}/.local/state/spwn-next","/Applications/Spwn Next.app","keychain: sh.spwn.next"],"left":[${disksLeft(place.home)}]}`,
        ]);
        expect([
            names(place.apps),
            names(join(place.home, '.local/bin')),
            names(join(place.home, '.local/state')),
            readFileSync(join(place.home, '.local/share/spwn-next/vms/dev/disk.img'), 'utf8'),
            keys.items(),
            untouched(keys),
        ]).toStrictEqual([['Other.app'], ['other', 'tool'], ['other'], 'disk', [], true]);
        expect([again, answeredAgain]).toStrictEqual([
            0,
            `{"removed":[],"left":[${disksLeft(place.home)}]}`,
        ]);
    });

    test('testAnUninstallPlanNamesTheSshConfigurationItEdits: the plan names .ssh/config in the home, never in .local', async () => {
        // Given - Spwn installed, over a fleet that takes its block back from the owner's ssh configuration
        const place = uninstallable();
        const told = toldOf(
            {
                home: { files: async () => await doorOn(place.root, place.home), path: place.home },
                install: {
                    app,
                    apps: await doorOn(place.root, place.apps),
                    at: '/Applications',
                    program,
                },
                keychain: await kept(),
                process: closed,
                started,
            },
            { fleet: () => ({ unled: async () => await Promise.resolve() }) },
        );

        // When - its plan is asked
        const [exit, answered] = await told('engine', 'uninstall', '--plan');

        // Then - the home's ssh configuration is among the writes, and nothing under .local/.ssh
        expect(exit).toBe(0);
        expect(answered).toContain(`"${place.home}/.ssh/config"`);
        expect(answered).not.toContain('.local/.ssh');
    });

    test('testAnUninstallSaysThePartItCouldNotTakeAway: the parts before it are gone, and it stays', async () => {
        // Given - Spwn installed, the folder of the apps refusing to be written
        const place = uninstallable();
        const apps = refusingDiscard(await doorOn(place.root, place.apps));
        const told = await uninstalling(place, { apps, keys: await kept() });

        // When - it is uninstalled
        const [exit, , refused] = await told('engine', 'uninstall', '--confirm', 'uninstall');

        // Then - the app is said, the state before it is gone, and the apps are whole
        expect(exit).not.toBe(0);
        expect(refused).toContain('engine.unremoved: /Applications/Spwn Next.app');
        expect([names(join(place.home, '.local/state')), names(place.apps)]).toStrictEqual([
            ['other'],
            ['Other.app', app],
        ]);
    });

    test.each([
        [
            'a file',
            (at: string) => {
                lay(at, '#!/bin/sh\n', 0o755);
            },
        ],
        [
            'a link elsewhere',
            (at: string) => {
                symlinkSync('/opt/elsewhere/spwn-next', at);
            },
        ],
    ])(
        'testAnUninstallKeepsWhatAnotherPutAtItsCommand: %s at the name of the command is kept, and said',
        async (_, put) => {
            // Given - Spwn installed, with something another put at its command
            const place = uninstallable();
            rmSync(join(place.home, '.local/bin/spwn-next'));
            put(join(place.home, '.local/bin/spwn-next'));
            const told = await uninstalling(place, { keys: await kept() });

            // When - it is uninstalled
            const [exit, answered] = await told('engine', 'uninstall', '--confirm', 'uninstall');

            // Then - it is kept, and said with why
            expect(exit).toBe(0);
            expect(answered).toContain(
                `{"path":"${place.home}/.local/bin/spwn-next","why":"it is no link Spwn made to its app, so it was kept as it is"}`,
            );
            expect(names(join(place.home, '.local/bin'))).toContain('spwn-next');
        },
    );

    test('testAnUninstallForgetsInTheLoginKeychainOfTheHomeNamed: through security alone, naming the service and that file; a home in part opens none', async () => {
        // Given - a home of the proof and a home named in part, and a security that deletes two items then finds none
        const place = uninstallable();
        const said: string[] = [];
        for (const home of [place.home, 'a/home/in/part']) {
            let deleted = 0;
            const mac = new Programs((command) => {
                if (command.args?.[0] !== 'delete-generic-password') {
                    return { errors: '', exit: 0, output: '' };
                }
                deleted += 1;
                return deleted > 2
                    ? { errors: '', exit: 44, output: '' }
                    : { errors: '', exit: 0, output: '' };
            });
            const told = toldOf({
                home: { files: async () => await doorOn(place.root, place.home), path: home },
                install: {
                    app,
                    apps: await doorOn(place.root, place.apps),
                    at: '/Applications',
                    program,
                },
                login: loginOf(mac),
                process: closed,
                started,
            });

            // When - it is uninstalled
            const [exit, answered] = await told('engine', 'uninstall', '--confirm', 'uninstall');
            said.push(
                JSON.stringify([
                    exit,
                    answered.includes('"keychain: sh.spwn.next"]')
                        ? 'removed'
                        : answered.includes('"path":"keychain: sh.spwn.next"')
                          ? 'left'
                          : 'none',
                    mac.asked.map((command) =>
                        [command.program, ...(command.args ?? [])].join(' '),
                    ),
                ]),
            );
        }

        // Then - the whole home's login keychain was reached by security alone; the home in part reached none
        const file = join(place.home, 'Library/Keychains/login.keychain-db');
        const deleting = `/usr/bin/security delete-generic-password -s sh.spwn.next ${file}`;
        expect(said).toStrictEqual([
            JSON.stringify([
                0,
                'removed',
                [deleting, deleting, deleting, `/usr/bin/security show-keychain-info ${file}`],
            ]),
            JSON.stringify([0, 'left', []]),
        ]);
    });

    test("testAnUninstallForgetsSpwnsItemsThroughTheVaultAlone: the vault's keychain holds none after, others' items are whole, and no program ran", async () => {
        // Given - Spwn installed, its keychain beside another service's item, and programs of this Mac that keep what ran
        const place = uninstallable();
        const keys = await kept();
        const mac = new Programs();
        const told = toldOf({
            home: { files: async () => await doorOn(place.root, place.home), path: place.home },
            install: {
                app,
                apps: await doorOn(place.root, place.apps),
                at: '/Applications',
                program,
            },
            keychain: keys,
            process: closed,
            programs: mac,
            started,
        });

        // When - it is uninstalled
        const [exit, answered] = await told('engine', 'uninstall', '--confirm', 'uninstall');

        // Then - the items went by the vault, the other service's item is whole, and no program ran
        expect([exit, answered.includes('"keychain: sh.spwn.next"]')]).toStrictEqual([0, true]);
        expect([keys.items(), untouched(keys), mac.asked]).toStrictEqual([[], true, []]);
    });

    test('testAnUninstallSaysTheKeychainItemsItLeft: with no keychain, and with one that refuses, the items stay and are said, and the rest is done', async () => {
        // Given - a keychain that refuses
        const refusing = await kept();
        refusing.refusing = true;
        const why =
            '{"path":"keychain: sh.spwn.next","why":"the keychain could not be reached, or did not let them go, so the items Spwn keeps there are left; remove them in Keychain Access"}';
        const outcomes: unknown[] = [];
        for (const keys of [undefined, refusing]) {
            const place = uninstallable();
            const told = await uninstalling(place, keys === undefined ? {} : { keys });

            // When - it is uninstalled
            const [exit, answered] = await told('engine', 'uninstall', '--confirm', 'uninstall');
            outcomes.push([
                exit,
                answered.includes(why),
                answered.includes('"keychain: sh.spwn.next"]'),
                names(place.apps),
            ]);
        }

        // Then - each said the items left, and took the app; the refusing keychain kept both items and others'
        expect(outcomes).toStrictEqual([
            [0, true, false, ['Other.app']],
            [0, true, false, ['Other.app']],
        ]);
        refusing.refusing = false;
        expect([refusing.items().length, untouched(refusing)]).toStrictEqual([2, true]);
    });

    test('testAnUninstallOnASharedHomeLeavesEveryOtherEntryAsItWas: every other entry of the home keeps its mode, bytes and target', async () => {
        // Given - a real home where Spwn is installed beside other programs' commands, states, settings and caches
        const place = uninstallable();
        const { apps } = place;
        rmSync(join(place.home, '.local/bin/spwn-next'));
        symlinkSync(`${apps}/${app}/${program}`, join(place.home, '.local/bin/spwn-next'));
        lay(join(place.home, '.config/other/settings.yaml'), 'theirs', 0o644);
        lay(join(place.home, '.cache/other/blob'), 'cached', 0o600);
        lay(join(place.home, '.ssh/config'), 'Host *\n', 0o600);
        lay(join(place.home, '.local/state/spwn-next-other/kept'), 'a neighbour named alike');
        lay(join(place.home, '.local/state/.other.spwn-0123456789abcdef/kept'), "another's");
        const before = [heldIn(place.home), heldIn(place.apps)];
        const told = await uninstalling(place, { at: apps, keys: await kept() });

        // When - it is uninstalled
        const [exit] = await told('engine', 'uninstall', '--confirm', 'uninstall');

        // Then - only Spwn's link, state and app are gone, and every other entry is as it was
        expect(exit).toBe(0);
        expect([heldIn(place.home), heldIn(place.apps)]).toStrictEqual([
            without(before[0] ?? new Map(), '.local/bin/spwn-next', '.local/state/spwn-next'),
            without(before[1] ?? new Map(), app),
        ]);
    });

    test('a run killed while it discarded a folder of Spwn is finished by the next, and a neighbour of that form is kept', async () => {
        // Given - a state and an app each half discarded by a killed run, beside another's folder of that form
        const place = uninstallable();
        lay(join(place.home, '.local/state/.spwn-next.spwn-0123456789abcdef/memory.db'), 'rows');
        lay(join(place.apps, `.${app}.spwn-fedcba9876543210/${program}`), '1.0.0', 0o755);
        lay(
            join(place.home, '.local/state/.spwn-next-other.spwn-0123456789abcdef/kept'),
            "another's",
        );
        lay(join(place.home, '.local/state/.spwn-next.spwn-short/kept'), 'not a mark of the door');
        const told = await uninstalling(place, { keys: await kept() });

        // When - it is uninstalled
        const [exit] = await told('engine', 'uninstall', '--confirm', 'uninstall');

        // Then - what the killed run left of Spwn is gone, and the rest is there
        expect(exit).toBe(0);
        expect([names(join(place.home, '.local/state')), names(place.apps)]).toStrictEqual([
            ['.spwn-next-other.spwn-0123456789abcdef', '.spwn-next.spwn-short', 'other'],
            ['Other.app'],
        ]);
    });

    test("Spwn's caches go, and the owner's preferences are kept and said", async () => {
        // Given - Spwn's caches and the owner's preferences in the home
        const place = uninstallable();
        lay(join(place.home, '.cache/spwn-next/images/base'), 'cached');
        lay(join(place.home, '.config/spwn-next/preferences.yaml'), 'colour: blue\n');
        const told = await uninstalling(place, { keys: await kept() });

        // When - it is uninstalled
        const [exit, answered] = await told('engine', 'uninstall', '--confirm', 'uninstall');

        // Then - the caches are said removed and gone, the preferences said left and whole
        expect(exit).toBe(0);
        expect(answered).toContain(`"${place.home}/.cache/spwn-next"`);
        expect(answered).toContain(
            `{"path":"${place.home}/.config/spwn-next","why":"your preferences, written by you; remove it by hand once you no longer want it"}`,
        );
        expect([
            names(join(place.home, '.cache')),
            readFileSync(join(place.home, '.config/spwn-next/preferences.yaml'), 'utf8'),
        ]).toStrictEqual([[], 'colour: blue\n']);
    });

    test.each([
        ['the state', '.local/state/spwn-next'],
        ['the caches', '.cache/spwn-next'],
        ['the folder .local', '.local'],
    ])(
        'no link is followed out of the home: %s as a link to a folder outside is refused, and what it names is whole',
        async (_, name) => {
            // Given - Spwn installed, one of its folders a link to a folder outside the home
            const place = uninstallable();
            const outside = join(place.root, 'outside');
            lay(join(outside, 'kept/precious'), "the owner's");
            rmSync(join(place.home, name), { force: true, recursive: true });
            mkdirSync(dirname(join(place.home, name)), { recursive: true });
            symlinkSync(outside, join(place.home, name));
            const told = await uninstalling(place, { keys: await kept() });

            // When - it is uninstalled
            const [exit, , refused] = await told('engine', 'uninstall', '--confirm', 'uninstall');

            // Then - it stops, says the part, and the folder outside is whole
            expect(exit).not.toBe(0);
            expect(refused).toContain('engine.unremoved');
            expect(readFileSync(join(outside, 'kept/precious'), 'utf8')).toBe("the owner's");
        },
    );
});
