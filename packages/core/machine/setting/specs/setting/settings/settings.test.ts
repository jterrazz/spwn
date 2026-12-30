import { settled } from '@spwn/test/double';

import { conformances } from '../../../../../engine/__tests__/extensiontest/conforms.ts';
import { filesAt } from '../../../../../engine/__tests__/extensiontest/home.ts';
import { newMachine } from '../../../../../engine/__tests__/extensiontest/machine.adapter.ts';
import type { Machine } from '../../../../../engine/__tests__/extensiontest/machine.adapter.ts';
import type { Extension } from '../../../../../extension/extension.ts';
import { thisMac } from '../../../../../extension/machine.ts';
import {
    atHome,
    awake,
    folder,
    full,
    homed,
    motd,
    painted,
    wallpaper,
} from '../../../__tests__/setting/proofs.ts';
import { Store } from '../../../__tests__/setting/shelf.adapter.ts';
import { compose, over } from '../../../composition.ts';
import { storeFailed as failedStore, unknownSetting } from '../../../contract/errors.ts';

const unknown = 'settings.unknown-setting: volume';
const notSet = 'settings.not-set: timezone';
const storeFailed = 'settings.store-failed: timezone: the disk is full';
const damage =
    'settings.damaged-block: motd: .motd: the block setting motd is damaged: its start at line 1 never ends: the line `# <<< spwn setting motd <<<` is missing after it';
const noHome = 'settings.no-home: motd on lab: no door reaches this home';

// value: every outcome of the calls, one a line: the call, what it proves, the machine asked, the words (`@mac` for
// This Mac), the exit, the answer and the refusal, apart by ` | `.
const outcomes: readonly string[] = [
    'settings.set | done, by the blocks of a setting given by code | dev | settings set --on dev motd hi | 0 | {"machine":"dev","name":"motd","value":"hi","effect":"write the block of .motd"}\n | ',
    'settings.set | done, a block already as Spwn writes it | dev | settings set --on dev motd hi | 0 | {"machine":"dev","name":"motd","value":"hi","effect":"the block of .motd is already as Spwn writes it"}\n | ',
    "settings.unset | no word, nothing taken back | dev | settings unset --on dev motd | 2 |  | confirmation.needed: the setting motd on the machine, taken back as far as it is still exactly Spwn's",
    'settings.unset | done, by taking its block back | dev | settings unset --on dev motd --yes | 0 | {"machine":"dev","name":"motd","effect":"take the block of .motd back"}\n | ',
    `settings.set | settings.damaged-block | box | settings set --on box motd hi | 2 |  | ${damage}`,
    `settings.unset | settings.damaged-block | box | settings unset --on box motd --yes | 2 |  | ${damage}`,
    'settings.set | settings.owners-block | cell | settings set --on cell motd hey | 2 |  | settings.owners-block: motd: .motd',
    'settings.set | settings.deleted-block | nook | settings set --on nook motd hey | 2 |  | settings.deleted-block: motd: .motd',
    `settings.set | settings.no-home | lab | settings set --on lab motd hi | 1 |  | ${noHome}`,
    `settings.unset | settings.no-home | lab | settings unset --on lab motd --yes | 1 |  | ${noHome}`,
    'settings.set | settings.not-here-yet | here | settings set --on @mac motd hi | 2 |  | settings.not-here-yet: motd',
    'settings.unset | settings.not-here-yet | here | settings unset --on @mac wallpaper --yes | 2 |  | settings.not-here-yet: wallpaper',
    'settings.set | settings.admin-step | dev | settings set --on dev awake on | 2 |  | settings.admin-step: awake',
    'settings.unset | settings.admin-step | dev | settings unset --on dev awake --yes | 2 |  | settings.admin-step: awake',
    'settings.set | done | dev | settings set --on dev timezone utc | 0 | {"machine":"dev","name":"timezone","value":"utc","effect":"kept"}\n | ',
    'settings.set | done, a second time | dev | settings set --on dev timezone europe/paris | 0 | {"machine":"dev","name":"timezone","value":"europe/paris","effect":"kept"}\n | ',
    'settings.set | done, by the steps of a setting given by code | dev | settings set --on dev wallpaper blue | 0 | {"machine":"dev","name":"wallpaper","value":"blue","effect":"paint the wall blue"}\n | ',
    'settings.show | done | dev | settings show --on dev timezone | 0 | {"machine":"dev","name":"timezone","value":"europe/paris"}\n | ',
    'settings.show | done, for a setting given by code | dev | settings show --on dev wallpaper | 0 | {"machine":"dev","name":"wallpaper","value":"blue"}\n | ',
    'settings.unset | done | dev | settings unset --on dev wallpaper --yes | 0 | {"machine":"dev","name":"wallpaper","effect":"strip the wall"}\n | ',
    'settings.unset | done, for a setting the store declares | dev | settings unset --on dev timezone --yes | 0 | {"machine":"dev","name":"timezone","effect":"forgotten"}\n | ',
    `settings.set | settings.unknown-setting | dev | settings set --on dev volume 3 | 2 |  | ${unknown}`,
    `settings.show | settings.unknown-setting | dev | settings show --on dev volume | 2 |  | ${unknown}`,
    `settings.unset | settings.unknown-setting | dev | settings unset --on dev volume --yes | 2 |  | ${unknown}`,
    'settings.set | settings.bad-value | dev | settings set --on dev timezone mars | 2 |  | settings.bad-value: timezone=mars',
    'settings.set | settings.bad-value, refused by the code that gives the setting | dev | settings set --on dev wallpaper none | 2 |  | settings.bad-value: wallpaper=none: a wallpaper is a colour',
    'settings.set | settings.not-applied | dev | settings set --on dev wallpaper red | 1 |  | settings.not-applied: wallpaper: paint the wall red (exit 1): paint: no red paint',
    'settings.show | nothing was kept of the value that was not applied | dev | settings show --on dev wallpaper | 2 |  | settings.not-set: wallpaper',
    `settings.show | settings.not-set | dev | settings show --on dev timezone | 2 |  | ${notSet}`,
    `settings.unset | settings.not-set | dev | settings unset --on dev timezone --yes | 2 |  | ${notSet}`,
    'settings.set | set on a machine that cannot take it back | lab | settings set --on lab wallpaper blue | 0 | {"machine":"lab","name":"wallpaper","value":"blue","effect":"paint the wall blue"}\n | ',
    'settings.unset | settings.not-applied | lab | settings unset --on lab wallpaper --yes | 1 |  | settings.not-applied: wallpaper: strip the wall (exit 1): strip: the paper is glued',
    `settings.set | settings.store-failed | full | settings set --on dev timezone utc | 1 |  | ${storeFailed}`,
    `settings.show | settings.store-failed | full | settings show --on dev timezone | 1 |  | ${storeFailed}`,
    `settings.unset | settings.store-failed | full | settings unset --on dev timezone --yes | 1 |  | ${storeFailed}`,
    'settings.show | a machine this host does not have | dev | settings show --on ghost timezone | 2 |  | extension.no-machine: ghost',
];

// value: the machines the outcomes are asked on, each over the brick that keeps its values or the one whose values
// refuse every read and write, by the name a line of the outcomes gives it.
async function machinesOf(): Promise<readonly [Extension, ReadonlyMap<string, Machine>]> {
    const store = new Store({ name: 'timezone', values: ['utc', 'europe/paris'] });
    const given = [wallpaper, motd, awake];
    const homes = homed({
        box: { '.motd': '# >>> spwn setting motd >>>\nhis\n' },
        cell: { '.motd': '# >>> spwn setting motd >>>\nhi\n# <<< spwn setting motd <<<\n' },
        dev: {},
        nook: { '.motd': "# the owner's greeting\n" },
    });
    const kept = over(store, store, homes, given);
    for (const held of ['box', 'lab', 'nook']) {
        await store.set(held, 'motd', 'hi');
    }
    return [
        kept,
        new Map([
            ['box', newMachine('box', kept)],
            ['cell', newMachine('cell', kept)],
            ['dev', painted('dev', kept)],
            ['full', newMachine('dev', over(store, full, homes, given))],
            ['here', newMachine(thisMac, kept)],
            ['lab', painted('lab', kept, true)],
            ['nook', newMachine('nook', kept)],
        ]),
    ];
}

// invariant: the example of set and show is typed as their usage reads it, and runs as it is written; the repairs
// point to the available names for an unknown setting and to the saved values for a store failure.
async function settingsExample(): Promise<void> {
    // Given - a guest with the settings commands installed
    const [, machines] = await machinesOf();
    const dev = machines.get('dev');

    const helps: string[] = [];

    // When - read both help pages and run the commands they recommend
    for (const verb of ['set', 'show']) {
        const [, help = ''] = (await dev?.command('settings', verb, '--help')) ?? [];
        helps.push(help);
    }
    const examples = helps.map((help) => help.split('Example\n  ')[1]?.split('\n')[0] ?? '');
    const ran = [];
    for (const example of examples) {
        const [exit] = (await dev?.command(...example.split(' ').slice(1))) ?? [];
        ran.push(exit);
    }

    // Then - the examples run and the repairs point to available names and the settings file
    expect(examples).toStrictEqual([
        'spwn settings set timezone utc --on dev',
        'spwn settings show timezone --on dev',
    ]);
    expect(ran).toStrictEqual([0, 0]);
    expect([unknownSetting.repair, failedStore.repair]).toStrictEqual([
        'run `spwn-next settings levels --on <machine>` to check the available setting names',
        'check the settings file for this machine under `.spwn/settings` in the project or `settings` in the app data folder and correct the reported problem',
    ]);
}

describe('settings', () => {
    afterEach(settled);

    test('testEveryDeclaredOutcomeOfSetting: every declared outcome of every call, once, through its command', async () => {
        // Given - a setting declared by data, two given by code, and a machine for each ground an outcome needs
        const [kept, machines] = await machinesOf();
        const rows = outcomes.map((line) => line.split(' | '));

        // When - each is asked in its order, and every call's success and failures are looked for among them
        const got: unknown[] = [];
        for (const [call, outcome, on = '', words = ''] of rows) {
            const args = words.split(' ').map((word) => (word === '@mac' ? thisMac : word));
            const answer = await machines.get(on)?.command(...args);
            got.push([call, outcome, ...(answer ?? [])].map(String));
        }
        const proven = new Set(rows.map(([call, outcome]) => `${call ?? ''} ${outcome ?? ''}`));
        const dev = machines.get('dev');
        const unproven = (kept.calls ?? []).flatMap((bound) => {
            const meta = dev === undefined ? undefined : bound(dev).meta();
            const all = [
                `${meta?.name ?? ''} done`,
                ...(meta?.errors ?? []).map((mode) => `${meta?.name ?? ''} ${mode.code}`),
            ];
            return all.filter((one) => !proven.has(one));
        });

        // Then - each answers exactly, and every declared outcome is proven
        expect([got, unproven]).toStrictEqual([
            rows.map((row) => [...row.slice(0, 2), ...row.slice(4)]),
            [],
        ]);
    });

    test("a setting's steps run in the home of the user they are for, its set and its undo alike, never where the machine starts a command", async () => {
        // Given - a machine that paints and strips from its user's home alone
        const store = new Store({ name: 'timezone', values: ['utc'] });
        const dev = painted('dev', over(store, store, undefined, [wallpaper]));

        // When - the wallpaper is set, then taken back
        const set = await dev.command('settings', 'set', '--on', 'dev', 'wallpaper', 'blue');
        const unset = await dev.command('settings', 'unset', '--on', 'dev', 'wallpaper', '--yes');

        // Then - both ran their steps through the shell moved to the home, and never bare
        expect([
            set[0],
            unset[0],
            dev.ran.includes(atHome('paint', 'blue').join(' ')),
            dev.ran.includes(atHome('strip').join(' ')),
            dev.ran.some((line) => line === 'paint blue' || line === 'strip'),
        ]).toStrictEqual([0, 0, true, true, false]);
    });

    test("a step its shell ends 70, as it ends one whose user has no home to enter, is refused in words that name the user's HOME", async () => {
        // Given - a machine whose shell ends the step 70, as it does when the user's HOME is unset or no folder
        const store = new Store({ name: 'timezone', values: ['utc'] });
        const part = over(store, store, undefined, [wallpaper]);
        const dev = newMachine('dev', part).answer('', 70, ...atHome('paint', 'blue'));

        // When - the wallpaper is set on it
        const set = await dev.command('settings', 'set', '--on', 'dev', 'wallpaper', 'blue');

        // Then - refused as not applied, the exit said with what it means
        expect(set).toStrictEqual([
            1,
            '',
            "settings.not-applied: wallpaper: paint the wall blue (exit 70: the shell ends a step so, before it runs, when the user's HOME is unset or names no folder it can enter)",
        ]);
    });

    test('testTheBrickConformsToTheAPI: every concept of the API says nothing against the brick', async () => {
        // Given - the brick over the files of an empty project, with no setting given by code
        const part = compose(await filesAt(folder()), [], {});

        // When - each concept of the API is run on it
        const said: string[] = [];
        for (const [name, refusals] of conformances(part)) {
            const refused = await refusals();
            said.push(...refused.map((one) => `${name}: ${one}`));
        }

        // Then - none says anything against it
        expect(said).toStrictEqual([]);
    });

    test('testTheExampleOfSettingsRunsAndItsRepairsSayWhereToLook', settingsExample);
});
