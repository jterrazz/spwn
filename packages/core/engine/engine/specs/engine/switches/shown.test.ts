import { background } from '../../../../../kernel/confirmation/context.ts';
import { shownAs } from '../../../../../kernel/confirmation/shown.ts';
import { from } from '../../../../../kernel/failure/mode.ts';
import { inProcess } from '../../../../../kernel/record/process.ts';
import { openSwitches } from '../../../internal/application/rows.ts';
import { Switches } from '../../../internal/application/switches.ts';

const context = background();
const dev = { extension: 'example', machine: 'dev' };

// value: the switches of dev, whose creation and whose file a proof changes, and the rows they keep.
function standing() {
    const shelf = inProcess();
    const ground = { creation: 'dev@1', declared: '{}' };
    const switches = new Switches({
        book: () => openSwitches(shelf),
        creation: async () => await Promise.resolve(ground.creation),
        declared: async () =>
            await Promise.resolve(['Machinefile', ground.declared, true] as const),
        locate: async (_context, machine) => await Promise.resolve(machine),
        names: ['example'],
        opted: [],
    });
    const rows = async () => JSON.stringify(await shelf.all(context));
    return { ground, rows, switches };
}

type Standing = ReturnType<typeof standing>;

// value: the code an act was refused with, none when it was done.
async function codeOf(act: Promise<unknown>): Promise<string> {
    try {
        await act;
        return '';
    } catch (error) {
        return from(error).mode.code;
    }
}

const acts = {
    off: ({ switches }: Standing) => [switches.foretold(false), switches.turn(false)] as const,
    on: ({ switches }: Standing) => [switches.foretold(true), switches.turn(true)] as const,
    unset: ({ switches }: Standing) =>
        [switches.unsetWould.bind(switches), switches.unset.bind(switches)] as const,
};

const names = ['off', 'on', 'unset'] as const;

describe('shown', () => {
    test.each(names)(
        'an extension turned since the plan of its %s is refused, and nothing is written',
        async (name) => {
            // Given - the plan of an act, then the extension turned off by another face
            const stands = standing();
            const [plan, act] = acts[name](stands);
            const { seen = '' } = await plan(context, dev);
            await stands.switches.own(context, 'dev', 'example', false);
            const before = await stands.rows();

            // When - the act comes with the mark of that plan
            const refused = await codeOf(act(shownAs(context, seen), dev));
            const after = await stands.rows();

            // Then - it is asked again, and the rows are as they were
            expect(seen).toMatch(/^[0-9a-f]{16}$/u);
            expect(refused).toBe('confirmation.changed');
            expect(after).toBe(before);
        },
    );

    test.each(names)('a machine made again since the plan of an %s is refused', async (name) => {
        // Given - the plan of an act, then dev made again under its name
        const stands = standing();
        const [plan, act] = acts[name](stands);
        const { seen = '' } = await plan(context, dev);
        stands.ground.creation = 'dev@2';

        // When - the act comes with the mark of that plan
        const refused = await codeOf(act(shownAs(context, seen), dev));
        const after = await stands.rows();

        // Then - it is asked again, and nothing is kept for the new one
        expect(refused).toBe('confirmation.changed');
        expect(after).toBe('[]');
    });

    test.each(names)(
        'an %s goes through on the mark of its plan when nothing changed',
        async (name) => {
            // Given - the plan of an act
            const stands = standing();
            const [plan, act] = acts[name](stands);
            const { seen = '' } = await plan(context, dev);

            // When - the act comes with its mark
            const { extension, on } = await act(shownAs(context, seen), dev);

            // Then - it is done
            expect([extension, on]).toStrictEqual(['example', name !== 'off']);
        },
    );

    test.each(names)('the mark of the plan of an %s fits no other act', async (name) => {
        // Given - the plan of an act
        const stands = standing();
        const { seen = '' } = await acts[name](stands)[0](context, dev);

        // When - each other act comes with its mark
        const refused: string[] = [];
        for (const other of names.filter((one) => one !== name)) {
            const [, act] = acts[other](stands);
            const code = await codeOf(act(shownAs(context, seen), dev));
            refused.push(code);
        }
        const after = await stands.rows();

        // Then - both are asked again, and nothing is written
        expect(refused).toStrictEqual(['confirmation.changed', 'confirmation.changed']);
        expect(after).toBe('[]');
    });
});
