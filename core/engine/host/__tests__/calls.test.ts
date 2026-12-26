import { example } from '@spwn/extensions/example';

import { defineCall } from '../../../extension/bind.ts';
import type { Call } from '../../../extension/command.ts';
import { machineSpace } from '../../../extension/extension.ts';
import type { Machine } from '../../../extension/machine.ts';
import { background, recordedTarget, recording } from '../../../kernel/confirmation/context.ts';
import { wire } from '../../../kernel/schema/schema.ts';
import { newMachine } from '../../specs/extensiontest/__setup__/machine.adapter.ts';
import { calls } from '../calls.ts';

describe('calls', () => {
    test('the declaration of an extension call is read once, however often the engine asks it', () => {
        // Given - the specimen's calls, each counting the times it is bound
        const specimen = example();
        const bound = { times: 0 };
        const counted = (specimen.calls ?? []).map((call): Call => {
            const counting = (machine: Machine): ReturnType<Call> => {
                bound.times += 1;
                return call(machine);
            };
            return call.command === undefined
                ? counting
                : Object.assign(counting, { command: call.command });
        });
        const handlers = calls({ ...specimen, calls: counted }, undefined, undefined);

        // When - each declaration is asked three times, as the engine asks every call's for each line it answers
        const first = handlers.map((handler) => handler.meta());
        const again = handlers.flatMap((handler) => [handler.meta(), handler.meta()]);

        // Then - each call was bound once, and every asking answered the very declaration the first one did
        expect(handlers.length).toBeGreaterThan(0);
        expect(bound.times).toBe(handlers.length);
        expect(again).toStrictEqual(first.flatMap((meta) => [meta, meta]));
        expect(again.every((meta, at) => meta === first[Math.floor(at / 2)])).toBe(true);
    });

    test('the machine an act was made on is told to the journal, whether or not the act is confirmed', async () => {
        // Given - an act that asks nothing, on a machine its host names
        const act = defineCall({
            declaration: {
                answers: wire.document('', {}),
                errors: [],
                example: 'aimed strike --on dev',
                inputs: {},
                name: 'aimed.strike',
                mark: 'acts',
                summary: 'Strike the machine named.',
            },
            run: async () => await Promise.resolve({}),
        });
        const aimed = { calls: [act], name: 'aimed', space: machineSpace, summary: 'Strikes.' };
        const [strike] = calls(
            aimed,
            async (_context, name) =>
                await Promise.resolve(
                    Object.assign(newMachine(name, aimed), { display: 'Studio Box' }),
                ),
            undefined,
        );
        const context = recording(background(), 'aimed.strike');

        // When - it is made
        await strike?.invoke(context, '{"machine":"dev"}');

        // Then - its line names that machine
        expect(recordedTarget(context)).toBe('Studio Box');
    });
});
