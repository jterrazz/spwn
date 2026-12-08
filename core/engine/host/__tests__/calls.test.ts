import { example } from '@spwn/extensions/example';

import type { Call } from '../../../extension/command.ts';
import type { Machine } from '../../../extension/machine.ts';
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
        expect(again).toEqual(first.flatMap((meta) => [meta, meta]));
        again.forEach((meta, at) => {
            expect(meta).toBe(first[Math.floor(at / 2)]);
        });
    });
});
