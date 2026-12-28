import { settled } from '@spwn/test/double';

import type { Admin } from '../../../../../engine/system/contract/root.ts';
import { keptOf, recordedOf, withDocuments } from '../../../../../extension/filed.ts';
import type { Key, Prepared } from '../../../../../extension/key.ts';
import { given } from '../../../../../kernel/confirmation/confirmation.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { bench, packOf, recordOf, simulates } from '../../../__tests__/plugin/bench.ts';
import type { Bench } from '../../../__tests__/plugin/bench.ts';

const context = background();

function errorOf(thrown: unknown): Error {
    return thrown instanceof Error ? thrown : new Error(String(thrown));
}

// value: a machine of the proofs on which plain, which needs no root, is installed as the user, its lists refreshed
// first.
function plainInstalls(benched: Bench): Bench {
    benched.dev
        .answer('', 0, 'apt-get', 'update', '-qq')
        .answer('', 0, 'apt-get', 'install', '-y', '-qq', '--no-remove', 'plain=1.0');
    return benched;
}

function keyOf(benched: Bench, name: string): Key {
    const key = (benched.part.keys ?? []).find((one) => one.name === name);
    if (key?.prepare === undefined) {
        throw new Error(`the brick gives no key \`${name}\` that carries out its own steps`);
    }
    return key;
}

// value: the admin steps of a plan, each with its exact command, as the Machinefile asks the rights for them.
function adminOf(prepared: Prepared): readonly Admin[] {
    return [...prepared.steps, ...prepared.removes.flatMap((removal) => removal.steps)]
        .filter((step) => step.root())
        .map((step) => {
            const [program = '', ...args] = step.run();
            return { command: { args, program }, does: step.does() };
        });
}

// value: one key of the brick as a Machinefile carries it out: its plan prepared beside the file's other documents and
// what the record of the file keeps for each key, the rights asked once, then the act it prepared, on the owner's
// word; or the refusal of its plan.
async function applied(
    benched: Bench,
    name: string,
    asked: {
        readonly wanted: string;
        readonly gone?: readonly string[];
        readonly beside?: ReadonlyMap<string, string>;
        readonly record?: ReadonlyMap<string, string>;
    },
): Promise<readonly [Prepared, Error | undefined]> {
    const { dev, root } = benched;
    let prepared: Prepared;
    try {
        prepared = (await keyOf(benched, name).prepare?.(
            withDocuments(context, asked.beside ?? new Map(), asked.record ?? new Map()),
            dev,
            asked.wanted,
            asked.gone ?? [],
        )) ?? { removes: [], steps: [] };
    } catch (error) {
        return [{ removes: [], steps: [] }, errorOf(error)];
    }
    const admin = adminOf(prepared);
    const authorized = admin.length > 0 ? await root.authorize(context, admin) : undefined;
    const carried = await prepared.carry?.(given(context), async (ran, step) => {
        const [program = '', ...args] = step.run();
        if (authorized === undefined) {
            throw new Error('no authorization was asked for an admin step');
        }
        const done = await authorized.run(ran, { args, program });
        return { exit: done.exit, output: done.output };
    });
    return [prepared, carried?.[1]];
}

describe('packs', () => {
    afterEach(settled);

    test('testAPackInstallsItsPluginsAfterTheKeyPlugins: one union, the plugins named by `plugins:` left to that key, and the record keeps every plugin of the packs', async () => {
        // Given - a pack of tool and plain, and a file whose `plugins:` names tool
        const benched = plainInstalls(bench());
        benched.packs.set('base', packOf(['tool', 'plain']));
        const beside = new Map([
            ['plugins', '["tool"]'],
            ['packs', '["base"]'],
        ]);

        const another = plainInstalls(bench());
        another.packs.set('base', packOf(['tool', 'plain']));

        // When - the key `packs` is planned beside it, then alone on another machine
        const [planned, failed] = await applied(benched, 'packs', { beside, wanted: '["base"]' });
        const [alone] = await applied(another, 'packs', { wanted: '["base"]' });

        // Then - it waits on `plugins`, installs plain alone beside it, tool too alone, and keeps both in its record
        expect([keyOf(benched, 'packs').waits, failed]).toStrictEqual([['plugins'], undefined]);
        expect(planned.steps.map((step) => step.run().join(' '))).toStrictEqual([
            'apt-get update -qq',
            '/usr/bin/env LANGUAGE=C apt-get install -y -qq --no-remove plain=1.0',
        ]);
        expect(alone.steps.map((step) => step.run().join(' '))).toStrictEqual([
            'apt-get update -qq',
            '/usr/bin/env LANGUAGE=C apt-get install -y -qq --no-remove tool=1.0',
            '/usr/bin/env LANGUAGE=C apt-get install -y -qq --no-remove tool-data=1.0',
            '/usr/bin/env LANGUAGE=C apt-get install -y -qq --no-remove git=1.0',
            '/usr/bin/env LANGUAGE=C apt-get install -y -qq --no-remove plain=1.0',
        ]);
        expect([recordedOf(planned), recordedOf(alone)]).toStrictEqual([
            '["tool","plain"]',
            '["tool","plain"]',
        ]);
        const [tool, plain] = [
            await recordOf(benched.shelf, context, 'tool'),
            await recordOf(benched.shelf, context, 'plain'),
        ];
        expect([tool, plain?.begun]).toStrictEqual([undefined, undefined]);
    });

    test('testAPluginDroppedFromAPackIsTakenBackUnlessTheFileStillNamesIt: by `plugins:` or another pack, or else by the record', async () => {
        // Given - tool applied by the pack base, then dropped from it
        const benched = plainInstalls(bench());
        const { dev, packs, shelf } = benched;
        simulates(dev, 'tool');
        packs.set('base', packOf(['tool']));
        await applied(benched, 'packs', { wanted: '["base"]' });
        const installed = await recordOf(shelf, context, 'tool');
        packs.set('base', packOf(['plain']));
        packs.set('more', packOf(['tool']));

        // When - the key is planned to take tool back while `plugins:` names it, while another pack does, then neither
        const [byPlugins] = await applied(benched, 'packs', {
            beside: new Map([['plugins', '["tool"]']]),
            gone: ['tool'],
            wanted: '["base"]',
        });
        const [byPack] = await applied(benched, 'packs', {
            gone: ['tool'],
            wanted: '["base", "more"]',
        });
        const [taken, failed] = await applied(benched, 'packs', {
            gone: ['tool'],
            wanted: '["base"]',
        });

        // Then - kept twice, then taken back with its record
        expect([installed?.added, byPlugins.removes, byPack.removes]).toStrictEqual([
            ['tool'],
            [],
            [],
        ]);
        expect([
            failed,
            taken.removes.map((one) => one.item),
            await recordOf(shelf, context, 'tool'),
        ]).toStrictEqual([undefined, ['tool'], undefined]);
    });

    test('testTheKeyPluginsKeepsAPluginAPackStillNames: a plugin `plugins:` no longer names stays while a pack of the file names it', async () => {
        // Given - tool applied by `plugins:`, and a pack that names it
        const benched = bench();
        const { dev, packs } = benched;
        simulates(dev, 'tool');
        packs.set('base', packOf(['tool']));
        await applied(benched, 'plugins', { wanted: '["tool"]' });

        // When - `plugins:` no longer names it, beside the pack, then with no pack
        const [kept] = await applied(benched, 'plugins', {
            beside: new Map([['packs', '["base"]']]),
            gone: ['tool'],
            wanted: '[]',
        });
        const [taken] = await applied(benched, 'plugins', { gone: ['tool'], wanted: '[]' });

        // Then - kept, then taken back
        expect([kept.removes, taken.removes.map((one) => one.item)]).toStrictEqual([[], ['tool']]);
    });

    test('a plugin a pack installed is not taken back while `plugins:` names it, once the file holds no `packs`', async () => {
        // Given - tool applied by the pack base
        const benched = bench();
        const { dev, packs } = benched;
        simulates(dev, 'tool');
        packs.set('base', packOf(['tool']));
        await applied(benched, 'packs', { wanted: '["base"]' });

        // When - the file no longer holds `packs`, `plugins:` names tool, and the key is asked to take tool back
        const [kept, failed] = await applied(benched, 'packs', {
            beside: new Map([['plugins', '["tool"]']]),
            gone: ['tool'],
            record: new Map([['packs', '["tool"]']]),
            wanted: '',
        });

        // Then - nothing is taken back, and its record still keeps tool
        expect([failed, kept.removes, recordedOf(kept)]).toStrictEqual([undefined, [], '["tool"]']);
    });

    test('a plugin both records list and the file names under neither key is taken back once, by the key `plugins`', async () => {
        // Given - tool applied by `plugins:`, and listed by the records of both keys
        const benched = bench();
        const { dev, packs } = benched;
        simulates(dev, 'tool');
        packs.set('base', packOf(['tool']));
        await applied(benched, 'plugins', { wanted: '["tool"]' });
        const record = new Map([
            ['plugins', '["tool"]'],
            ['packs', '["tool"]'],
        ]);

        // When - the file holds neither key, and both are asked to take tool back
        const [byPacks] = await applied(benched, 'packs', { gone: ['tool'], record, wanted: '' });
        const [byPlugins, failed] = await applied(benched, 'plugins', {
            gone: ['tool'],
            record,
            wanted: '',
        });

        // Then - `packs` takes nothing back and drops its record, `plugins` takes tool back
        expect([
            byPacks.removes,
            recordedOf(byPacks),
            byPlugins.removes.map((one) => one.item),
            failed,
        ]).toStrictEqual([[], '', ['tool'], undefined]);
    });

    test('a plugin a pack drops as it adds another stays in the record through an apply that takes nothing back, and a later apply asked to take back takes it', async () => {
        // Given - tool applied by the pack base, then the source of base drops tool and adds plain
        const benched = plainInstalls(bench());
        const { dev, packs, shelf } = benched;
        simulates(dev, 'tool');
        packs.set('base', packOf(['tool']));
        const [first] = await applied(benched, 'packs', { wanted: '["base"]' });
        packs.set('base', packOf(['plain']));

        // When - a nightly apply, which takes nothing back, installs plain; then an apply asked to take back
        const [nightly, failedAtNight] = await applied(benched, 'packs', {
            record: new Map([['packs', recordedOf(first) ?? '']]),
            wanted: '["base"]',
        });
        const kept = recordedOf(nightly) ?? '';
        const [taken, failed] = await applied(benched, 'packs', {
            gone: ['plain', 'tool'],
            record: new Map([['packs', kept]]),
            wanted: '["base"]',
        });

        // Then - the night installs plain and its record keeps tool; the next apply takes tool back and keeps plain
        expect([
            recordedOf(first),
            failedAtNight,
            nightly.steps.map((step) => step.run().join(' ')),
            kept,
        ]).toStrictEqual([
            '["tool"]',
            undefined,
            [
                'apt-get update -qq',
                '/usr/bin/env LANGUAGE=C apt-get install -y -qq --no-remove plain=1.0',
            ],
            '["plain","tool"]',
        ]);
        expect([
            failed,
            taken.removes.map((one) => one.item),
            recordedOf(taken),
            await recordOf(shelf, context, 'tool'),
        ]).toStrictEqual([undefined, ['tool'], '["plain"]', undefined]);
    });

    test.each([
        ['a setting', packOf(['tool'], 'settings: { git-identity: me }\n'), 'settings'],
        ['a pack', packOf(['tool'], 'packs: [other]\n'), 'packs'],
    ])(
        'testAPackThatNamesMoreThanPluginsIsRefused: a pack that names %s refuses the whole plan before anything runs',
        async (_what, file, key) => {
            // Given - a pack that names more than plugins
            const benched = bench();
            benched.packs.set('odd', file);

            // When - the key plans it
            const [planned, failed] = await applied(benched, 'packs', { wanted: '["odd"]' });

            // Then - refused as unfit, by the key it names, and nothing ran
            expect([
                failed?.message.startsWith('plugins.unfit: odd: '),
                failed?.message.includes(key),
                planned.steps,
                benched.root.ran,
            ]).toStrictEqual([true, true, [], []]);
        },
    );

    test('testAPackNoSourceHoldsIsRefused: the whole plan, by its name', async () => {
        // Given - no pack named lost
        const benched = bench();

        // When - the key plans it
        const [, failed] = await applied(benched, 'packs', { wanted: '["lost"]' });

        // Then - refused by its name
        expect(failed?.message).toBe('plugins.no-pack: lost');
    });

    test('the key `packs` names no item of a document it was handed, and reads its record as the plugins it holds', () => {
        // Given - the brick's key `packs`
        const key = keyOf(bench(), 'packs');

        // When - the items of a document of packs, and of a record, are asked
        const kept = keptOf(key);
        const read = [key.items?.('["base"]'), kept?.('["tool","plain"]'), kept?.('null')];

        // Then - none, then each plugin the record keeps, then none
        expect(read).toStrictEqual([[], ['tool', 'plain'], []]);
    });
});
