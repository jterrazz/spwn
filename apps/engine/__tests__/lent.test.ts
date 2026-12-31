import { besideOf } from '@spwn/core/kernel/call/beside';
import { bind } from '@spwn/core/kernel/call/call';
import { steppingOf } from '@spwn/core/kernel/call/stepping';

import { Operations } from '../operations.ts';
import { asker, fieldOf, found, reading } from './support/lasting.ts';
import { engine, gate, lasts, making, open, replacing, sorted } from './support/staged.ts';

const macos = '{"image":"macos"}';

// value: an update of macos whose new copy is being made, and a make of dev from macos beside it.
function ground() {
    const registry = new Operations({ now: () => 0 });
    const copy = gate();
    const make = gate();
    const ran: string[] = [];
    const calls = engine(
        [replacing(copy, ran), making({ claim: open, make }, ran, true)],
        registry,
    );
    const update = async (): Promise<unknown> =>
        await found(calls, 'images.update').invoke(asker([], reading), macos);
    const create = async (): Promise<unknown> =>
        await found(calls, 'machines.create').invoke(
            asker([], reading),
            '{"name":"dev","image":"macos"}',
        );
    return { copy, create, make, ran, registry, update };
}

// invariant: an update lends the image it replaces while its new copy is made, and nothing else.
const dev = '{"name":"dev","image":"base"}';
// value: an apply of the machine it names, which writes, runs a step inside its guest at a gate, then writes again.
function beside() {
    const registry = new Operations({ now: () => 0 });
    const writes = gate();
    const step = gate();
    const make = gate();
    const ran: string[] = [];
    const apply = bind(
        {
            ...lasts,
            example: 'machinefile apply',
            inputs: { machine: { help: 'machine', how: 'flag' } },
            name: 'machinefile.apply',
            summary: 'Apply.',
        },
        async (context, input) => {
            await writes.through();
            await steppingOf(context)(async () => {
                await step.through();
            });
            ran.push(`applied ${input.machine}`);
            return input.machine;
        },
    );
    const calls = engine([apply, making({ claim: open, make }, ran, true)], registry);
    const lines: unknown[] = [];
    return {
        create: async () =>
            await found(calls, 'machines.create').invoke(asker(lines, reading), dev),
        lines,
        make,
        on: async (machine: string) =>
            await found(calls, 'machinefile.apply').invoke(
                asker([], reading),
                JSON.stringify({ machine }),
            ),
        ran,
        registry,
        step,
        writes,
    };
}
// value: the steps of the make a registry holds, by their names.
function waited(registry: Operations): readonly string[] {
    const make = registry.list().find((one) => one.call === 'machines.create');
    return make?.steps.map((one) => one.name) ?? [];
}

describe('lent', () => {
    test('a machine is made from the old image while its new copy is, and the swap waits for that make', async () => {
        // Given - an update whose copy is held at its gate
        const { copy, create, make, ran, update } = ground();
        const updated = update();
        await copy.reached;

        // When - a machine is made from the image, and the copy ends while the make holds
        const made = create();
        await make.reached;
        copy.letGo();
        await Bun.sleep(20);
        const during = [...ran];
        make.letGo();

        // Then - the swap ran only once the make had ended
        expect([await made, await updated, during, ran.at(-1)]).toStrictEqual([
            'dev',
            'macos',
            ['read macos', 'copy macos', 'claim dev', 'make dev'],
            'swap macos',
        ]);
    });

    test('a second update of the same image begins only once the first has swapped', async () => {
        // Given - two updates asked at once, the first copy held at its gate
        const { copy, ran, registry, update } = ground();
        const both = Promise.all([update(), update()]);
        await copy.reached;
        await Bun.sleep(20);
        const during = [...ran];

        // When - the first copy ends
        copy.letGo();
        await both;

        // Then - the second read what the first left, and neither waited for the other's key for good
        expect([during, ran, sorted(registry)]).toStrictEqual([
            ['read macos', 'copy macos'],
            ['read macos', 'copy macos', 'swap macos', 'read macos', 'copy macos', 'swap macos'],
            ['images.update done', 'images.update done'],
        ]);
    });

    // invariant: a make names its machine, so it runs beside the steps an act on another machine runs inside its guest; it
    // waits for what that act writes, and for every act on its own machine, and says which it waits for.
    test('a machine is made while a step of an apply on another one runs', async () => {
        // Given - an apply of tour, held in a step inside its guest
        const { create, make, on, ran, registry, step, writes } = beside();
        writes.letGo();
        const applying = on('tour');
        await step.reached;

        // When - dev is made, and the step ends only then
        make.letGo();
        const made = await create();
        const during = [...ran];
        step.letGo();

        // Then - dev was made while the step ran, waiting for nothing
        expect([made, during, await applying, waited(registry)]).toStrictEqual([
            'dev',
            ['claim dev', 'make dev'],
            'tour',
            [],
        ]);
    });

    test.each([
        ['wait', ['stopped dev', 'started web']],
        ['last', ['stopped dev', 'started web']],
        ['', ['started web', 'stopped dev']],
    ])('a start told `%s` lends the turn while it waits for room', async (told, expected) => {
        // Given - a start of web, held where it waits for room
        const room = gate();
        const ran: string[] = [];
        const input = { help: 'input', how: 'flag' } as const;
        const starting = bind(
            {
                ...lasts,
                example: 'machines start',
                inputs: { last: input, name: input, wait: input },
                name: 'machines.start',
                summary: 'Start.',
            },
            async (context) => {
                await besideOf(context)(async () => {
                    await room.through();
                });
                ran.push('started web');
                return 'web';
            },
        );
        const calls = engine([starting], new Operations({ now: () => 0 }));
        const started = found(calls, 'machines.start').invoke(
            asker([], reading),
            JSON.stringify({ name: 'web', ...(told !== '' && { [told]: 'true' }) }),
        );
        await room.reached;

        // When - the machine that holds the room is stopped, then there is room
        const stopping = async (): Promise<void> => {
            await found(calls, 'machines.stop').invoke(asker([], reading), '{"machine":"dev"}');
            ran.push('stopped dev');
        };
        const stopped = stopping();
        await Bun.sleep(20);
        room.letGo();
        await Promise.all([started, stopped]);

        // Then - the stop ran while the start waited, and only then
        expect(ran).toStrictEqual(expected);
    });

    test('a make waits for what an apply on another machine writes, and names the apply it waits for', async () => {
        // Given - an apply of tour, held while it writes
        const { create, make, on, ran, registry, step, writes } = beside();
        const applying = on('tour');
        await writes.reached;

        // When - dev is asked, then the apply goes on
        make.letGo();
        const creating = create();
        await Bun.sleep(20);
        const during = [[...ran], waited(registry)];
        writes.letGo();
        step.letGo();

        // Then - dev waited, said for what, and was made
        expect([during, await creating, await applying]).toStrictEqual([
            [[], ['wait for another act: Applying the Machinefile to tour']],
            'dev',
            'tour',
        ]);
    });

    test('a make waits for an act on the machine of its own name, whatever that act does', async () => {
        // Given - an apply of dev, held in a step inside its guest
        const { create, lines, make, on, ran, step, writes } = beside();
        writes.letGo();
        const applying = on('dev');
        await step.reached;

        // When - dev is asked, then the step ends
        make.letGo();
        const creating = create();
        await Bun.sleep(20);
        const during = [...ran];
        step.letGo();

        // Then - the make ran only after the apply, and its asker was told of it from its claim on
        expect([during, await applying, await creating, ran]).toStrictEqual([
            [],
            'dev',
            'dev',
            ['applied dev', 'claim dev', 'make dev'],
        ]);
        expect(lines.map((line) => fieldOf(line, 'state')).at(-1)).toBe('done');
    });
});
