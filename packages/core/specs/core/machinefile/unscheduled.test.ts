import { settled } from '@spwn/test/double';

import type { Extension } from '../../../extension/extension.ts';
import { runOnMachine } from '../../../extension/extension.ts';
import { defineKey } from '../../../extension/key.ts';
import { strict } from '../../../extension/strict.ts';
import { background } from '../../../kernel/confirmation/context.ts';
import { wire } from '../../../kernel/schema/schema.ts';
import { writes } from '../../../kernel/step/step.ts';
import { plan } from '../../../machine/machinefile/contract/documents.ts';
import { ask } from '../__setup__/ask.ts';
import { debian } from '../__setup__/library.ts';
import { fleet, released } from '../__setup__/machines.ts';

const file = '@studio/dev';
const context = background();
const booted = debian([]);
const encoder = new TextEncoder();

const poem: Extension = {
    grants: [runOnMachine],
    keys: [
        defineKey({
            name: 'poem',
            plan: async (_context, _machine, wanted) =>
                await Promise.resolve([writes(`say ${wanted}`, ['say', wanted])]),
            wanted: wire.text(),
        }),
    ],
    name: 'poem',
    summary: 'Says a poem.',
};

// value: a running dev that follows a shared file which still says `update-at`, with what an earlier Spwn left in the
// memory beside it: the hour of its nights on the row of the file, and a row of each store only the nights had.
async function scheduled() {
    let now = new Date('2026-12-01T12:00');
    const raw = encoder.encode("kind: machinefile\nupdate-at: '03:00'\npoem: hello\n");
    const on = await fleet([{ name: 'dev', running: true }], {
        besides: () => ({
            library: async () => await Promise.resolve([raw, true, 'a'.repeat(40)] as const),
        }),
        extensions: [poem],
        guests: {
            ...booted,
            answers: (guest, command, input) =>
                command[0] === 'say'
                    ? { errors: '', exit: 0, output: '' }
                    : booted.answers?.(guest, command, input),
        },
        world: { clock: { now: () => now } },
    });
    await ask(on, 'machinefile', 'follow', '--on', 'dev', file);
    const [row] = await on.shelf.list(context, 'machinefile.follows');
    if (row === undefined) {
        throw new Error('dev follows nothing');
    }
    const hour = String.raw`\"nightly\":\"03:00\"`;
    const held = new TextDecoder().decode(row.document).replace(/\}"/u, `,${hour}}"`);
    await on.shelf.put(context, row.store, row.key, encoder.encode(held));
    for (const store of ['machinefile.nights', 'machinefile.shares', 'machinefile.marks']) {
        await on.shelf.put(context, store, row.key, encoder.encode('{"date":"2026-11-30"}'));
    }
    const beat = async (at: string) => {
        now = new Date(at);
        const [exit] = await on.run('engine', 'beat', 'dev');
        return exit;
    };
    const said = () => on.asked.filter((words) => words.includes('say')).length;
    return { beat, held, on, said };
}

afterEach(settled);

describe('unscheduled', () => {
    afterEach(released);

    // invariant: a machine changes only when its file is applied, so an hour an earlier Spwn stored starts nothing: not
    // when it passes, not after the engine slept through it, not on a later day.
    test('a machine that follows a file with a stored hour is left alone when that hour passes', async () => {
        // Given - dev follows a file it does not match yet, with an hour stored for its nights
        const { beat, held, on, said } = await scheduled();

        // When - the engine beats before that hour, at it, after it, and the days after
        const beats = [];
        for (const at of [
            '2026-12-01T12:00',
            '2026-12-02T02:59',
            '2026-12-02T03:00',
            '2026-12-02T03:01',
            '2026-12-02T09:00',
            '2026-12-03T03:00',
            '2026-12-05T18:00',
        ]) {
            beats.push(await beat(at));
        }
        const listed = await ask(on, 'machinefile', 'list', '--on', 'dev');

        // Then - each beat went well, no step reached dev, and it still reads as behind its file
        expect(held).toContain(String.raw`\"nightly\":\"03:00\"`);
        expect(new Set(beats)).toStrictEqual(new Set([0]));
        expect(said()).toBe(0);
        expect(listed).toContain('"matches":false');
        expect(listed).not.toContain('03:00');
    });

    test('the same machine takes its file when a person applies it by hand', async () => {
        // Given - dev with that stored hour, which passed
        const { beat, on, said } = await scheduled();
        await beat('2026-12-02T03:00');

        // When - its file is planned, then applied
        const planned = await ask(on, 'machinefile', 'plan', '--on', 'dev', file);
        const { digest } = strict(planned, plan);
        const [exit] = await on.run(
            'machinefile',
            'apply',
            '--on',
            'dev',
            file,
            '--seen',
            digest,
            '--yes',
        );

        // Then - the plan holds the step, and the apply ran it once
        expect(planned).toContain('say hello');
        expect([exit, said()]).toStrictEqual([0, 1]);
    });
});
