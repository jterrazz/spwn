import { settled } from '@spwn/test/double';

import type { Machine } from '../../../../../engine/specs/extensiontest/__setup__/machine.adapter.ts';
import type { Admin, Authorized } from '../../../../../engine/system/contract/root.ts';
import type { Extension } from '../../../../../extension/extension.ts';
import type { Carried, Prepared } from '../../../../../extension/key.ts';
import { given } from '../../../../../kernel/confirmation/confirmation.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import type { Install } from '../../../contract/documents.ts';
import { bench, recordOf, simulates } from '../__setup__/bench.ts';
import type { Root } from '../__setup__/bench.ts';

const context = background();

type Applied = readonly [Prepared, readonly Carried[], Error | undefined];

// value: the key `plugins` as a Machinefile carries it out: one plan prepared, the rights asked once for every admin
// step of it, then the act it prepared, handed that one authorization, on the owner's word.
async function applied(
    dev: Machine,
    root: Root,
    part: Extension,
    wanted: string,
    ...gone: readonly string[]
): Promise<Applied> {
    const key = (part.keys ?? []).find((one) => one.name === 'plugins');
    if (part.keys?.length !== 1 || key?.prepare === undefined) {
        throw new Error('the brick gives no key `plugins` that carries out its own steps');
    }
    let prepared: Prepared;
    try {
        prepared = await key.prepare(context, dev, wanted, gone);
    } catch (error) {
        return [{ removes: [], steps: [] }, [], error as Error];
    }
    const steps = [...prepared.steps, ...prepared.removes.flatMap((removal) => removal.steps)];
    const admin: Admin[] = steps
        .filter((step) => step.root())
        .map((step) => {
            const [program = '', ...args] = step.run();
            return { command: { args, program }, does: step.does() };
        });
    const authorized: Authorized | undefined =
        admin.length > 0 ? await root.authorize(context, admin) : undefined;
    const [carried, failed] = (await prepared.carry?.(given(context), async (ran, step) => {
        const [program = '', ...args] = step.run();
        if (authorized === undefined) {
            throw new Error('no authorization was asked for an admin step');
        }
        const done = await authorized.run(ran, { args, program });
        return { exit: done.exit, output: done.output };
    })) ?? [[], undefined];
    return [prepared, carried, failed];
}

function read(raw: string | undefined): Install | undefined {
    return raw === undefined ? undefined : (JSON.parse(raw) as Install);
}

describe('key', () => {
    afterEach(settled);

    test('testTheKeyInstallsThroughThePathOfAnInstall: the record is written before the manager runs, root is asked once, by the Machinefile', async () => {
        // Given - dev and the brick's key
        const { dev, part, root, shelf } = bench();

        // When - the key is applied for tool, then again
        const [prepared, carried, failed] = await applied(dev, root, part, '["tool"]');
        const after = await recordOf(shelf, context, 'tool');
        const [again, , againFailed] = await applied(dev, root, part, '["tool"]');

        // Then - three steps planned and carried, root asked once, the record written before and read again after,
        // and the same app planned again plans nothing
        expect([
            failed,
            prepared.steps.length,
            carried.length,
            carried[0]?.does === prepared.steps[0]?.does(),
            root.seen.length,
        ]).toStrictEqual([undefined, 3, 3, true, 1]);
        expect(read(root.first?.get('tool on dev'))?.added).toStrictEqual(['tool', 'tool-data']);
        expect([after?.added, after?.source.startsWith('sha256:')]).toStrictEqual([['tool'], true]);
        expect([againFailed, again.steps.length]).toStrictEqual([undefined, 0]);
    });

    test('testTheKeyRefusesAChangedSourceUntilItIsNamedAgain: a changed app refuses the whole plan of the key, and the owner names it again by an install', async () => {
        // Given - tool applied, then its app changed
        const { dev, part, root } = bench();
        await applied(dev, root, part, '["tool"]');
        root.library.set(
            'tool',
            (root.library.get('tool') ?? '').replace('app:\n', 'app:\n    needs: [sudo]\n'),
        );
        const ran = root.ran.length;

        // When - the key is applied, then the owner names it again, then the key is applied again
        const [, , refused] = await applied(dev, root, part, '["tool"]');
        const [ranAfter, askedAfter] = [root.ran.length, root.asked.length];
        const [exit, , named] = await dev.command('plugins', 'install', '--on', 'dev', 'tool', '--confirm', 'tool');
        const [again, , againFailed] = await applied(dev, root, part, '["tool"]');

        // Then - refused before anything ran, named again by the owner, then the key plans nothing
        expect([refused?.message, ranAfter, askedAfter]).toStrictEqual([
            'plugins.source-changed: tool',
            ran,
            1,
        ]);
        expect([exit, named, againFailed, again.steps.length]).toStrictEqual([0, '', undefined, 0]);
    });

    test('testTheKeyTakesBackOnlyWhatTheInstallRecordHolds: only a recorded plugin, only what it added, and never one the file still wants requires', async () => {
        // Given - tool applied, plain held by another program, and a plugin that requires tool
        const { dev, part, root, shelf } = bench();
        root.library.set(
            'needs-tool',
            "kind: plugin\nsummary: 'Needs the tool.'\nrequires: [tool]\napp:\n    methods:\n        - os: any\n          script:\n              run: install-it\n",
        );
        root.hold('plain', true);
        simulates(dev, 'tool');
        await applied(dev, root, part, '["tool"]');

        // When - the file wants what requires tool while tool is gone, then wants nothing with tool and plain gone
        const [kept, , keptFailed] = await applied(dev, root, part, '["needs-tool"]', 'tool');
        const [prepared, , failed] = await applied(dev, root, part, '[]', 'tool', 'plain');

        // Then - tool is kept while required, then taken back alone; git and plain stay, and the record is gone
        expect([keptFailed, kept.removes]).toStrictEqual([undefined, []]);
        expect([failed, prepared.removes.map((removal) => removal.item)]).toStrictEqual([
            undefined,
            ['tool'],
        ]);
        expect([root.asked.at(-1), root.held.get('git'), root.held.get('plain')]).toStrictEqual([
            ['apt-get remove -y -qq tool'],
            true,
            true,
        ]);
        expect(await recordOf(shelf, context, 'tool')).toBeUndefined();
    });
});
