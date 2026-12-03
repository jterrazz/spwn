import { settled } from '@spwn/test/double';

import { conformances } from '../../../../../engine/specs/extensiontest/host/__setup__/conforms.ts';
import { newMachine } from '../../../../../engine/specs/extensiontest/__setup__/machine.adapter.ts';
import type { Machine } from '../../../../../engine/specs/extensiontest/__setup__/machine.adapter.ts';
import { thisMac } from '../../../../../extension/machine.ts';
import { over } from '../../../composition.ts';
import { full, homed, motd, painted, wallpaper } from '../__setup__/proofs.ts';
import { Store } from '../__setup__/store.adapter.ts';

// value: one outcome of a call: the call, what it proves, the machine asked, the words, and the exit, the answer and
// the refusal it gives.
type Outcome = readonly [
    call: string,
    outcome: string,
    on: Machine,
    words: readonly string[],
    exit: number,
    answered: string,
    refused: string,
];

const unknown = 'settings.unknown-setting: volume';
const notSet = 'settings.not-set: timezone';
const storeFailed = 'settings.store-failed: timezone: the disk is full';

function words(line: string): readonly string[] {
    return line.split(' ');
}

describe('settings', () => {
    afterEach(settled);

    test('testEveryDeclaredOutcomeOfSetting: every declared outcome of every call, once, through its command', async () => {
        // Given - a setting declared by data, two given by code, and a machine for each ground an outcome needs
        const store = new Store({ name: 'timezone', values: ['utc', 'europe/paris'] });
        const given = [wallpaper, motd];
        const homes = homed({
            box: { '.motd': '# >>> spwn setting motd >>>\nhis\n' },
            cell: { '.motd': '# >>> spwn setting motd >>>\nhi\n# <<< spwn setting motd <<<\n' },
            dev: {},
            nook: { '.motd': "# the owner's greeting\n" },
        });
        const kept = over(store, store, homes, given);
        const dev = painted('dev', kept);
        const lab = painted('lab', kept, true);
        const onFull = newMachine('dev', over(store, full, homes, given));
        const box = newMachine('box', kept);
        const cell = newMachine('cell', kept);
        const here = newMachine(thisMac, kept);
        const nook = newMachine('nook', kept);
        for (const held of ['box', 'lab', 'nook']) {
            await store.set(held, 'motd', 'hi');
        }
        const outcomes: readonly Outcome[] = [
            ['settings.set', 'done, by the blocks of a setting given by code', dev, words('settings set --on dev motd hi'), 0, '{"machine":"dev","name":"motd","value":"hi","effect":"write the block of .motd"}\n', ''],
            ['settings.set', 'done, a block already as Spwn writes it', dev, words('settings set --on dev motd hi'), 0, '{"machine":"dev","name":"motd","value":"hi","effect":"the block of .motd is already as Spwn writes it"}\n', ''],
            ['settings.unset', 'no word, nothing taken back', dev, words('settings unset --on dev motd'), 2, '', "confirmation.needed: the setting motd on the machine, taken back as far as it is still exactly Spwn's"],
            ['settings.unset', 'done, by taking its block back', dev, words('settings unset --on dev motd --yes'), 0, '{"machine":"dev","name":"motd","effect":"take the block of .motd back"}\n', ''],
            ['settings.set', 'settings.damaged-block', box, words('settings set --on box motd hi'), 2, '', 'settings.damaged-block: motd: .motd: the block setting motd is damaged: its start at line 1 never ends'],
            ['settings.unset', 'settings.damaged-block', box, words('settings unset --on box motd --yes'), 2, '', 'settings.damaged-block: motd: .motd: the block setting motd is damaged: its start at line 1 never ends'],
            ['settings.set', 'settings.owners-block', cell, words('settings set --on cell motd hey'), 2, '', 'settings.owners-block: motd: .motd'],
            ['settings.set', 'settings.deleted-block', nook, words('settings set --on nook motd hey'), 2, '', 'settings.deleted-block: motd: .motd'],
            ['settings.set', 'settings.no-home', lab, words('settings set --on lab motd hi'), 1, '', 'settings.no-home: motd on lab: no door reaches this home'],
            ['settings.unset', 'settings.no-home', lab, words('settings unset --on lab motd --yes'), 1, '', 'settings.no-home: motd on lab: no door reaches this home'],
            ['settings.set', 'settings.not-here-yet', here, ['settings', 'set', '--on', thisMac, 'motd', 'hi'], 2, '', 'settings.not-here-yet: motd'],
            ['settings.unset', 'settings.not-here-yet', here, ['settings', 'unset', '--on', thisMac, 'wallpaper', '--yes'], 2, '', 'settings.not-here-yet: wallpaper'],

            ['settings.set', 'done', dev, words('settings set --on dev timezone utc'), 0, '{"machine":"dev","name":"timezone","value":"utc","effect":"kept"}\n', ''],
            ['settings.set', 'done, a second time', dev, words('settings set --on dev timezone europe/paris'), 0, '{"machine":"dev","name":"timezone","value":"europe/paris","effect":"kept"}\n', ''],
            ['settings.set', 'done, by the steps of a setting given by code', dev, words('settings set --on dev wallpaper blue'), 0, '{"machine":"dev","name":"wallpaper","value":"blue","effect":"paint the wall blue"}\n', ''],
            ['settings.show', 'done', dev, words('settings show --on dev timezone'), 0, '{"machine":"dev","name":"timezone","value":"europe/paris"}\n', ''],
            ['settings.show', 'done, for a setting given by code', dev, words('settings show --on dev wallpaper'), 0, '{"machine":"dev","name":"wallpaper","value":"blue"}\n', ''],
            ['settings.unset', 'done', dev, words('settings unset --on dev wallpaper --yes'), 0, '{"machine":"dev","name":"wallpaper","effect":"strip the wall"}\n', ''],
            ['settings.unset', 'done, for a setting the store declares', dev, words('settings unset --on dev timezone --yes'), 0, '{"machine":"dev","name":"timezone","effect":"forgotten"}\n', ''],

            ['settings.set', 'settings.unknown-setting', dev, words('settings set --on dev volume 3'), 2, '', unknown],
            ['settings.show', 'settings.unknown-setting', dev, words('settings show --on dev volume'), 2, '', unknown],
            ['settings.unset', 'settings.unknown-setting', dev, words('settings unset --on dev volume --yes'), 2, '', unknown],
            ['settings.set', 'settings.bad-value', dev, words('settings set --on dev timezone mars'), 2, '', 'settings.bad-value: timezone=mars'],
            ['settings.set', 'settings.bad-value, refused by the code that gives the setting', dev, words('settings set --on dev wallpaper none'), 2, '', 'settings.bad-value: wallpaper=none: a wallpaper is a colour'],
            ['settings.set', 'settings.not-applied', dev, words('settings set --on dev wallpaper red'), 1, '', 'settings.not-applied: wallpaper: paint the wall red (exit 1)'],
            ['settings.show', 'nothing was kept of the value that was not applied', dev, words('settings show --on dev wallpaper'), 2, '', 'settings.not-set: wallpaper'],
            ['settings.show', 'settings.not-set', dev, words('settings show --on dev timezone'), 2, '', notSet],
            ['settings.unset', 'settings.not-set', dev, words('settings unset --on dev timezone --yes'), 2, '', notSet],
            ['settings.set', 'set on a machine that cannot take it back', lab, words('settings set --on lab wallpaper blue'), 0, '{"machine":"lab","name":"wallpaper","value":"blue","effect":"paint the wall blue"}\n', ''],
            ['settings.unset', 'settings.not-applied', lab, words('settings unset --on lab wallpaper --yes'), 1, '', 'settings.not-applied: wallpaper: strip the wall (exit 1)'],

            ['settings.set', 'settings.store-failed', onFull, words('settings set --on dev timezone utc'), 1, '', storeFailed],
            ['settings.show', 'settings.store-failed', onFull, words('settings show --on dev timezone'), 1, '', storeFailed],
            ['settings.unset', 'settings.store-failed', onFull, words('settings unset --on dev timezone --yes'), 1, '', storeFailed],
            ['settings.show', 'a machine this host does not have', dev, words('settings show --on ghost timezone'), 2, '', 'extension.no-machine: ghost'],
        ];

        // When - each is asked in its order, and every call's success and failures are looked for among them
        const got: (readonly [string, string, number, string, string])[] = [];
        for (const [call, outcome, on, args] of outcomes) {
            const [exit, answered, refused] = await on.command(...args);
            got.push([call, outcome, exit, answered, refused]);
        }
        const proven = new Set(outcomes.map(([call, outcome]) => `${call} ${outcome}`));
        const unproven = (kept.calls ?? []).flatMap((bound) => {
            const meta = bound(dev).meta();
            return [`${meta.name} done`, ...meta.errors.map((mode) => `${meta.name} ${mode.code}`)].filter(
                (one) => !proven.has(one),
            );
        });

        // Then - each answers exactly, and every declared outcome is proven
        expect([got, unproven]).toStrictEqual([
            outcomes.map(([call, outcome, , , exit, answered, refused]) => [call, outcome, exit, answered, refused]),
            [],
        ]);
    });

    test('testTheBrickConformsToTheAPI: every concept of the API says nothing against the brick', async () => {
        // Given - the brick over a store in memory, with no home and no setting given by code
        const store = new Store();
        const part = over(store, store, undefined, []);

        // When - each concept of the API is run on it
        const said: string[] = [];
        for (const [name, refusals] of conformances(part)) {
            const refused = await refusals();
            said.push(...refused.map((one) => `${name}: ${one}`));
        }

        // Then - none says anything against it
        expect(said).toStrictEqual([]);
    });
});
