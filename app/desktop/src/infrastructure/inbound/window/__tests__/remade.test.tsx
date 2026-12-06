import { describe, expect, test } from 'vitest';

import type { Engine } from '../../../../application/gateway/engine.ts';
import type { Transport } from '../../../outbound/engine/watched.ts';
import { desk } from '../desk.ts';
import { answerOf, bones, composedOver, drawn, settled, shell, work } from './wired.ts';

// value: an engine on the wire that lists the operations handed and answers every read at once, its tree the one that
// value: holds dev.
function listing(held: readonly unknown[]): Engine {
    const transport: Transport = (call, input, heard) => {
        if (call !== 'operations.watch' && call !== 'hypervisor.show') {
            queueMicrotask(() => {
                heard({
                    kind: 'line',
                    line: JSON.stringify({ answer: answerOf(call, input, [...held]) }),
                });
            });
        }
        return () => undefined;
    };
    return composedOver(transport);
}

// value: a make of dev the engine lists, as it ended.
function madeDev(id: string, state: string): unknown {
    return {
        by: 'owner',
        call: 'machines.create',
        cancellable: false,
        ended: 1,
        id,
        label: 'Making dev',
        started: 0,
        state,
        steps: [],
        target: { kind: 'machine', name: 'dev' },
        ...(state === 'failed' ? { failure: 'machine.no-image' } : {}),
    };
}

// invariant: LA-L4B read finding 1: a claimed id is given back once its record is gone, so the engine may list an old
// invariant: make of dev that failed beside a later one, done: the machine it made is drawn made, never Not made.
describe('remade', () => {
    test('a machine made again after a make of it failed is drawn made, with no skeleton row', async () => {
        // Given - an engine that lists a failed make of dev, then a later make of dev, done, and whose tree lists dev
        const engine = listing([madeDev('old', 'failed'), madeDev('new', 'done')]);

        // When - the window opens over it
        const held = desk(engine, shell, work);
        await settled();
        const text = await drawn(held);
        held.close();

        // Then - dev's row neither says Not made nor is a skeleton
        expect([text.includes('Not made'), bones(text)]).toStrictEqual([false, 0]);
    });
});
