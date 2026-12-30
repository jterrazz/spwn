import { settled } from '@spwn/test/double';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { Upkeep } from '../../../engine/rules/composition.ts';
import { remember } from '../../../extension/bind.ts';
import { thisMac } from '../../../extension/machine.ts';
import { given } from '../../../kernel/confirmation/confirmation.ts';
import { background, withMaintenance } from '../../../kernel/confirmation/context.ts';
import { inProcess } from '../../../kernel/record/process.ts';
import type { Shelf } from '../../../kernel/record/record.ts';
import { machineOf, projectOf } from '../../../machine/machinefile/__tests__/machinefile/proofs.ts';
import { compose, declared } from '../../../machine/machinefile/composition.ts';
import { follows } from '../../../machine/machinefile/contract/documents.ts';
import { list } from '../../../machine/machinefile/contract/machinefile.ts';
import { fleet, released } from '../__setup__/machines.ts';

const context = withMaintenance(background(), () => () => undefined);
const sunday = new Date(2026, 11, 13, 3);

async function extension(
    source: string,
    broken = false,
    shelf: Shelf = inProcess(),
    enable = 'images',
) {
    const project = await projectOf({
        Machinefile: source,
        'base.yaml': 'update-at: "02:60"\n',
        'night.yaml': 'update-at: "03:00"\n',
    });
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
    const calls = upkeep.rules?.calls;
    const turnOn = calls?.find((one) => one.meta().name === 'rules.enable');
    await turnOn?.invoke(
        enable === 'images' ? given(context) : context,
        JSON.stringify({ rule: enable }),
    );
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
    const listing = async () =>
        await calls?.find((one) => one.meta().name === 'rules.list')?.invoke(context, '{}');
    return { claims, freed, run, listing };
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
    // Given - a schedule can specify an invalid hour directly or through a parent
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

    // Then - each refusal explains the valid forms and leaves claims and images alone
    expect(results).toStrictEqual([skipped, skipped, skipped, skipped]);
}

async function valid() {
    // Given - an absent, null, disabled or overridden update hour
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

    // Then - the default runs once, "never" skips cleanup and a local hour takes precedence
    expect(results).toStrictEqual([once, once, once, [[], 0]]);
}

async function failure() {
    // Given - the journal cannot record a completed cleanup
    const { run, claims, freed } = await extension('update-at: "03:00"', true);

    // When - run the cleanup and repeat it for the same night
    const text = await message(run);
    await run();

    // Then - the failure names the rule while the saved claim prevents another deletion
    expect([text, await claims(), freed]).toStrictEqual([
        'Could not record the images rule in the journal.',
        1,
        ['idle'],
    ]);
}

async function rollback() {
    // Given - a successful cleanup has already claimed one Sunday in SQLite
    const { shelf } = await fleet([]);
    const first = await extension('{}', false, shelf);
    await first.run();
    const next = new Date(2026, 11, 20, 3);

    // When - fail the next journal write, reopen and revisit both dates
    const broken = await extension('{}', true, shelf);
    const reported = await message(async () => {
        await broken.run(next);
    });
    const reopened = await extension('{}', false, shelf);
    await reopened.run();
    await reopened.run(next);

    // Then - the claim survives the journal error and no replay deletes another image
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
    // Given - the guest follows a valid Machinefile and has security upkeep enabled
    const on = await fleet([{ name: 'dev', running: true }]);
    const file = join(on.project, 'Machinefile');
    writeFileSync(file, 'update-at: "03:00"\n');
    const [follow] = await on.run('machinefile', 'follow', '--on', 'dev', 'Machinefile');
    const [enabled] = await on.run('rules', 'enable', 'security');

    // When - replace the schedule with an invalid inherited time and run the beat
    writeFileSync(file, 'extends: base.yaml\n');
    writeFileSync(join(on.project, 'base.yaml'), 'update-at: false\n');
    const result = await on.run('engine', 'beat', 'dev');
    const rows = await on.shelf.list(context, 'rules.nights');

    // Then - the engine reports the invalid hour and records no night claim
    expect([follow, enabled, result, rows]).toStrictEqual([
        0,
        0,
        [1, '', 'engine.job-failed: machinefile.upkeep: Invalid update-at. Use HH:MM or never.'],
        [],
    ]);
}

// value: the needs an upkeep told of one guest an image build left says of This Mac, then of a machine.
async function leftover() {
    // Given - an interrupted build left a guest on the host
    const project = await projectOf({ Machinefile: '{}' });
    const files = compose(project.files, [], undefined);
    const upkeep = new Upkeep(async () => await Promise.resolve([]), list, undefined);
    upkeep.setup({ shelf: inProcess() }, undefined);
    const need = { says: 'A build left a guest.', repair: 'Delete it.' };
    upkeep.connect(
        { inspect: async () => await Promise.resolve([]), remove: async () => undefined },
        {
            candidates: async () => await Promise.resolve([]),
            claims: async () => await Promise.resolve(new Set<string>()),
            free: async () => undefined,
            left: async () => await Promise.resolve([need]),
        },
        async (_context, machine) => await Promise.resolve(machine),
    );
    const mac = machineOf(thisMac, files);
    const on = declared(project.files, async () => await Promise.resolve(mac));
    const check = upkeep.maintain(files, on).checks?.find((one) => one.name === 'builds');

    // When - read the host and guest needs
    const read = [
        await check?.read(context, mac),
        await check?.read(context, machineOf('lab', files)),
    ];

    // Then - only This Mac has a repair for the leftover guest
    expect(read).toStrictEqual([[need], []]);
}

afterEach(settled);

describe('upkeep', () => {
    afterEach(released);

    test.each(['{}', 'update-at: "03:00"', 'extends: night.yaml'])(
        'the Sunday schedule from %s cannot switch on automatic deletion',
        async (source) => {
            // Given - a followed Machinefile and just the difference check enabled
            const shelf = inProcess();
            const { claims, freed, run, listing } = await extension(
                source,
                false,
                shelf,
                'difference',
            );
            const before = await listing();

            // When - a host beat reaches the default, direct or inherited upkeep hour
            await run();
            const after = await listing();
            const choices = await shelf.list(context, 'rules.switches');

            // Then - the beat ran, both deletion switches stayed off, and only the check made a claim
            const benches: unknown = expect.objectContaining({ id: 'old-benches', on: false });
            const images: unknown = expect.objectContaining({ id: 'images', on: false });
            const rules: unknown = expect.arrayContaining([benches, images]);
            expect(before).toMatchObject({ rules });
            expect(after).toMatchObject({ rules });
            expect(choices.map((row) => row.key)).toStrictEqual(['difference']);
            expect([await claims(), freed]).toStrictEqual([1, []]);
        },
    );

    test('a composed beat surfaces an inherited invalid hour before recording a claim', beat);

    test('what an interrupted image build left is a need of This Mac alone', leftover);

    test('direct and inherited invalid hours surface before any claim', invalid);

    test('absent and null use the default, never suppresses it and a direct hour wins', valid);

    test('journal failure surfaces without its cause or a second deletion', failure);

    test('after a journal failure the SQLite claim survives reopening and rollback', rollback);
});
