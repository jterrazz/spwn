import { macOnly } from '@spwn/core/engine/engine/contract/scoped';
import { realKernel } from '@spwn/core/engine/system';
import { calledBy, callingAs } from '@spwn/core/kernel/call/caller';
import { given } from '@spwn/core/kernel/confirmation/confirmation';
import { background, recordedTarget } from '@spwn/core/kernel/confirmation/context';
import { from } from '@spwn/core/kernel/failure/mode';

import { declared } from '../declared.ts';
import { guarded, One } from '../guarded.ts';
import { kept } from './support/ground.ts';
import { settled } from './support/specimens.ts';

const kernel = realKernel(() => {
    throw new Error('the process was asked to end');
});

// value: each act one that manages asks, and the words that name lab.
const acts: readonly (readonly [string, object])[] = [
    ['machines.delete', { name: 'lab', seen: '0123456789abcdef' }],
    ['machines.edit', { cpus: '4', machine: 'lab' }],
    ['machines.restart', { machine: 'lab' }],
    ['machines.start', { name: 'lab' }],
    ['machines.stop', { machine: 'lab' }],
];

// value: what the journal keeps of each act dev asks, and of a create, over the real declarations: each act ends well,
// behind a gate that lets dev in, or refuses it.
async function lines(lets: boolean): Promise<readonly string[]> {
    const said: string[] = [];
    const named = [...acts, ['machines.create', { image: 'base', name: 'lab' }] as const];
    const calls = declared(kernel)
        .filter((one) => named.some(([name]) => name === one.meta().name))
        .map((one) => ({ invoke: async () => await Promise.resolve({}), meta: () => one.meta() }));
    const answers = guarded(new One(), background(), {
        calls,
        gated: (handler, _tell, refused) => ({
            invoke: async (context, raw, each) => {
                const why = macOnly.of(handler.meta().name);
                if (!lets) {
                    await refused?.(context, handler.meta(), raw, why);
                    throw why;
                }
                return await handler.invoke(context, raw, each);
            },
            meta: () => handler.meta(),
        }),
        keep: async (context, name, error) => {
            const how = error === undefined ? 'done' : from(error).mode.code;
            const on = recordedTarget(context) ?? 'none';
            said.push(`${calledBy(context)?.id ?? 'the owner'} ${name} ${on} ${how}`);
            await Promise.resolve();
        },
        log: kept(),
        now: () => 0,
    });
    const dev = { creation: 'dev@20261130T000000Z', id: 'dev' };
    for (const [name, input] of named) {
        const call = answers.find((one) => one.meta().name === name);
        const asked = given(callingAs(background(), dev));
        await settled(call?.invoke(asked, JSON.stringify(input)));
    }
    return said;
}

describe('faced', () => {
    test.each([
        ['ended', true, 'done'],
        ['was refused', false, 'engine.mac-only'],
    ])(
        'each act of one that manages that %s is one line of that machine',
        async (_what, lets, how) => {
            // Given - dev, which manages, and an engine that answers or refuses
            // When - dev asks each
            const said = await lines(lets);

            // Then - each is one line, under its name, about the machine it was on; one made says its own name as it is made
            expect(said).toStrictEqual([
                ...acts.map(([name]) => `dev ${name} lab ${how}`),
                `dev machines.create none ${how}`,
            ]);
        },
    );
});
