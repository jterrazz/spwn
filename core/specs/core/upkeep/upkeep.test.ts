import { settled } from '@spwn/test/double';
import { Upkeep } from '../../../engine/rules/composition.ts';
import { remember } from '../../../extension/bind.ts';
import { thisMac } from '../../../extension/machine.ts';
import { background, withMaintenance } from '../../../kernel/confirmation/context.ts';
import { inProcess } from '../../../kernel/record/process.ts';
import { compose, declared } from '../../../machine/machinefile/composition.ts';
import { follows } from '../../../machine/machinefile/contract/documents.ts';
import { list } from '../../../machine/machinefile/contract/machinefile.ts';
import { machineOf, projectOf } from '../../../machine/machinefile/specs/machinefile/__setup__/proofs.ts';

const context = withMaintenance(background(), () => () => undefined);
const sunday = new Date(2026, 11, 13, 3);

async function extension(source: string, broken = false) {
    const project = await projectOf({ Machinefile: source, 'base.yaml': 'update-at: "02:60"\n' });
    const files = compose(project.files, [], undefined);
    const machine = machineOf(thisMac, files);
    await remember(context, machine, follows, { file: 'Machinefile' });
    const shelf = inProcess();
    const upkeep = new Upkeep(async () => await Promise.resolve([]), list, undefined);
    const freed: string[] = [];
    upkeep.setup({ shelf }, {
        lines: async () => await Promise.resolve([]),
        keep: async () => {
            if (broken) { throw new Error('sensitive storage detail'); }
        },
    });
    const enable = upkeep.rules?.calls.find((one) => one.meta().name === 'rules.enable');
    await enable?.invoke(context, '{"rule":"images"}');
    upkeep.creation = async () => await Promise.resolve('this-mac');
    upkeep.jobs = () => ({
        machines: async () => await Promise.resolve([]),
        images: async () => await Promise.resolve(['idle']),
        free: async (id) => { freed.push(id); },
        remove: async () => { throw new Error('unexpected removal'); },
    });
    const part = upkeep.maintain(files, declared(project.files, async () => await Promise.resolve(machine)));
    const job = part.jobs?.find((one) => one.name === 'upkeep');
    if (!job) { throw new Error('missing job'); }
    const run = async () => await job.run(context, machine, sunday);
    const claims = async () => (await shelf.list(context, 'rules.nights')).length;
    return { claims, freed, run };
}

describe('upkeep', () => {
    afterEach(settled);
    test('direct and inherited invalid hours surface before any claim', async () => {
        for (const source of ['update-at: false', 'update-at: "3:00"', 'update-at: "02:60"', 'extends: base.yaml']) {
            const { run, claims, freed } = await extension(source);
            await expect(run()).rejects.toThrow('update-at');
            expect([await claims(), freed]).toStrictEqual([0, []]);
        }
    });
    test('absent and null use the default, never suppresses it and a direct hour wins', async () => {
        for (const source of ['{}', 'update-at: null', 'extends: base.yaml\nupdate-at: "03:00"']) {
            const { run, freed } = await extension(source);
            await run();
            expect(freed).toStrictEqual(['idle']);
        }
        const { run, claims } = await extension('update-at: never');
        await run();
        expect(await claims()).toBe(0);
    });
    test('journal failure surfaces without its cause or a second deletion', async () => {
        const { run, claims, freed } = await extension('update-at: "03:00"', true);
        await expect(run()).rejects.toThrow(/^Could not record the images rule in the journal\.$/u);
        await run();
        expect([await claims(), freed]).toStrictEqual([1, ['idle']]);
    });
});
