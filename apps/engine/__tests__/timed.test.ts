import { planning } from '@spwn/core/kernel/call/call';
import type { Handler } from '@spwn/core/kernel/call/call';
import { background } from '@spwn/core/kernel/confirmation/context';

import { guarded, One } from '../guarded.ts';
import { timed } from '../timed.ts';
import { kept } from './__setup__/ground.ts';
import { change } from './__setup__/specimens.ts';

// value: an engine of one act that asks no word and runs `took` ms, and the names of the acts it was handed.
function ran(name: string, took: number): { readonly call: Handler; readonly told: string[] } {
    let at = 0;
    const told: string[] = [];
    const [call] = guarded(new One(), background(), {
        calls: [
            change(name, async () => {
                at += took;
                return await Promise.resolve({});
            }),
        ],
        clock: () => at,
        ended: (ended) => {
            told.push(ended);
        },
        log: kept(),
        now: () => 0,
    });
    if (call === undefined) {
        throw new Error('the engine answers no call');
    }
    return { call, told };
}

describe('timed', () => {
    test('a long act that asks no word is handed once as it ends, and a short one is not', async () => {
        // Given - an update of the images that runs 70 s, and one that ends just under 30 s
        const long = ran('images.update', 70_000);
        const short = ran('images.update', 29_999);

        // When - each is asked
        await long.call.invoke(background(), '{}');
        await short.call.invoke(background(), '{}');

        // Then - only the long one is handed, once
        expect([long.told, short.told]).toStrictEqual([['images.update'], []]);
    });

    test('a long beat of the engine, which nobody asked, is handed to nothing', async () => {
        // Given - the engine's own beat, which runs 70 s
        const beat = ran('engine.beat', 70_000);

        // When - it is asked
        await beat.call.invoke(background(), '{}');

        // Then - it is not handed
        expect(beat.told).toStrictEqual([]);
    });

    test('a long plan, which changes nothing, is handed to nothing', async () => {
        // Given - an act whose plan takes 70 s to foresee
        let at = 0;
        const told: string[] = [];
        const act: Handler = {
            invoke: async () => {
                at += 70_000;
                return await Promise.resolve('{}');
            },
            meta: () => change('images.update', async () => await Promise.resolve({})).meta(),
        };
        const plan = timed(
            act,
            (name) => {
                told.push(name);
            },
            () => at,
        );

        // When - its plan is asked, then the act itself
        await plan.invoke(planning(background()), '{}');
        const planned = [...told];
        await plan.invoke(background(), '{}');

        // Then - only the act is handed
        expect([planned, told]).toStrictEqual([[], ['images.update']]);
    });
});
