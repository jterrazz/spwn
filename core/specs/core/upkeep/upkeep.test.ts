import { settled } from '@spwn/test/double';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { Upkeep } from '../../../engine/rules/composition.ts';
import { remember } from '../../../extension/bind.ts';
import { thisMac } from '../../../extension/machine.ts';
import { background, withMaintenance } from '../../../kernel/confirmation/context.ts';
import { inProcess } from '../../../kernel/record/process.ts';
import type { Shelf } from '../../../kernel/record/record.ts';
import { compose, declared } from '../../../machine/machinefile/composition.ts';
import { follows } from '../../../machine/machinefile/contract/documents.ts';
import { list } from '../../../machine/machinefile/contract/machinefile.ts';
import {
    machineOf,
    projectOf,
} from '../../../machine/machinefile/specs/machinefile/__setup__/proofs.ts';
import { fleet, released } from '../__setup__/machines.ts';

const context = withMaintenance(background(), () => () => undefined);
const sunday = new Date(2026, 11, 13, 3);

async function extension(source: string, broken = false, shelf: Shelf = inProcess()) {
    const project = await projectOf({ Machinefile: source, 'base.yaml': 'update-at: "02:60"\n' });
    const files = compose(project.files, [], undefined);
    const machine = machineOf(thisMac, files);
    await remember(context, machine, follows, { file: 'Machinefile' });
    const upkeep = new Upkeep(async () => await Promise.resolve([]), list, undefined);
    const freed: string[] = [];
    upkeep.setup(
        { shelf },
        {
            lines: async () => await Promise.resolve([]),
            keep: async () => {
                if (broken) {
                    throw new Error('sensitive storage detail');
                }
            },
        },
    );
    const enable = upkeep.rules?.calls.find((one) => one.meta().name === 'rules.enable');
    await enable?.invoke(context, '{"rule":"images"}');
    upkeep.creation = async () => await Promise.resolve('this-mac');
    upkeep.jobs = () => ({
        machines: async () => await Promise.resolve([]),
        images: async () => await Promise.resolve(['idle'].map((name) => ({ name, guest: name }))),
        free: async ({ name: id }) => {
            freed.push(id);
        },
        remove: async () => {
            throw new Error('unexpected removal');
        },
    });
    const part = upkeep.maintain(
        files,
        declared(project.files, async () => await Promise.resolve(machine)),
    );
    const job = part.jobs?.find((one) => one.name === 'upkeep');
    if (!job) {
        throw new Error('missing job');
    }
    const run = async (date = sunday) => {
        await job.run(context, machine, date);
    };
    const claims = async () => {
        const rows = await shelf.list(context, 'rules.nights');
        return rows.length;
    };
    return { claims, freed, run };
}

async function message(run: () => Promise<void>): Promise<string> {
    try {
        await run();
        return '';
    } catch (error) {
        return error instanceof Error ? error.message : 'unknown';
    }
}

async function invalid() {
    const results = [];
    for (const source of [
        'update-at: false',
        'update-at: "3:00"',
        'update-at: "02:60"',
        'extends: base.yaml',
    ]) {
        const { run, claims, freed } = await extension(source);
        results.push([await message(run), await claims(), freed]);
    }
    const skipped = ['Invalid update-at. Use HH:MM or never.', 0, []];
    expect(results).toStrictEqual([skipped, skipped, skipped, skipped]);
}

async function valid() {
    const results = [];
    for (const source of [
        '{}',
        'update-at: null',
        'extends: base.yaml\nupdate-at: "03:00"',
        'update-at: never',
    ]) {
        const { run, freed, claims } = await extension(source);
        await run();
        results.push([freed, await claims()]);
    }
    const once = [['idle'], 1];
    expect(results).toStrictEqual([once, once, once, [[], 0]]);
}

async function failure() {
    const { run, claims, freed } = await extension('update-at: "03:00"', true);
    const text = await message(run);
    await run();
    expect([text, await claims(), freed]).toStrictEqual([
        'Could not record the images rule in the journal.',
        1,
        ['idle'],
    ]);
}

async function rollback() {
    const { shelf } = await fleet([]);
    const first = await extension('{}', false, shelf);
    await first.run();
    const next = new Date(2026, 11, 20, 3);
    const broken = await extension('{}', true, shelf);
    const reported = await message(async () => {
        await broken.run(next);
    });
    const reopened = await extension('{}', false, shelf);
    await reopened.run();
    await reopened.run(next);
    expect([
        reported,
        first.freed,
        broken.freed,
        reopened.freed,
        await reopened.claims(),
    ]).toStrictEqual([
        'Could not record the images rule in the journal.',
        ['idle'],
        ['idle'],
        [],
        1,
    ]);
}

async function beat() {
    const on = await fleet([{ name: 'dev', running: true }]);
    const file = join(on.project, 'Machinefile');
    writeFileSync(file, 'update-at: "03:00"\n');
    const [follow] = await on.run('machinefile', 'follow', '--on', 'dev', 'Machinefile');
    const [enabled] = await on.run('rules', 'enable', 'security');
    writeFileSync(file, 'extends: base.yaml\n');
    writeFileSync(join(on.project, 'base.yaml'), 'update-at: false\n');
    const result = await on.run('engine', 'beat', 'dev');
    const rows = await on.shelf.list(context, 'rules.nights');
    expect([follow, enabled, result, rows]).toStrictEqual([
        0,
        0,
        [1, '', 'engine.job-failed: machinefile.upkeep: Invalid update-at. Use HH:MM or never.'],
        [],
    ]);
}

afterEach(settled);

describe('upkeep', () => {
    afterEach(released);

    test('a composed beat surfaces an inherited invalid hour before recording a claim', beat);

    test('direct and inherited invalid hours surface before any claim', invalid);

    test('absent and null use the default, never suppresses it and a direct hour wins', valid);

    test('journal failure surfaces without its cause or a second deletion', failure);

    test('after a journal failure the SQLite claim survives reopening and rollback', rollback);
});
