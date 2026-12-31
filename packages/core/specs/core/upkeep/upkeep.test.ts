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
import { compose } from '../../../machine/machinefile/composition.ts';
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
    const part = upkeep.maintain(files);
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

async function ignored() {
    // Given - a followed file that says nothing of an hour, then one of each word the key once took
    const results = [];
    for (const source of ['{}', 'update-at: null', 'update-at: "04:00"', 'update-at: never']) {
        const { run, freed, claims } = await extension(source);

        // When - the hour of the upkeep comes
        await run();
        results.push([freed, await claims()]);
    }

    // Then - the rule its owner turned on ran once at that hour, whatever the file says
    const once = [['idle'], 1];
    expect(results).toStrictEqual([once, once, once, once]);
}

async function failure() {
    // Given - the journal cannot record a completed cleanup
    const { run, claims, freed } = await extension('{}', true);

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
    const check = upkeep.maintain(files).checks?.find((one) => one.name === 'builds');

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

    test.each(['{}', 'update-at: "03:00"'])(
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

            // When - a host beat reaches the hour of the upkeep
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

    test('what an interrupted image build left is a need of This Mac alone', leftover);

    test('a rule runs at the hour of the upkeep, whatever `update-at` a file still says', ignored);

    test('journal failure surfaces without its cause or a second deletion', failure);

    test('after a journal failure the SQLite claim survives reopening and rollback', rollback);
});
