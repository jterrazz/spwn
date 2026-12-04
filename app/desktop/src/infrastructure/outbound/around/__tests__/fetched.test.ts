import type { PageRead } from '@spwn/core/extension/display';
import { describe, expect, test } from 'vitest';

import type { Acted, Call, Engine, Image, Staged } from '../../../../application/gateway/engine.ts';
import { imaged } from '../imaged.ts';
import { asking, IMAGES, listingOf, read } from './framed.fixtures.ts';

// value: an engine whose calls are each answered done once let go, with the promise that the first call reached it.
function gated(): {
    readonly calls: string[];
    readonly engine: Engine;
    readonly go: () => void;
    readonly reached: Promise<void>;
} {
    const calls: string[] = [];
    const reached = Promise.withResolvers<undefined>();
    const answered = Promise.withResolvers<Acted>();
    return {
        calls,
        engine: {
            ...asking().engine,
            act: async (call: Call) => {
                calls.push(call.call);
                reached.resolve(undefined);
                return await answered.promise;
            },
        },
        go: () => {
            answered.resolve({ says: 'done', state: 'done' });
        },
        reached: reached.promise,
    };
}

// value: a timer that holds what it was handed to run, each run when the proof turns it.
function turning(): {
    readonly later: (ms: number, then: () => void) => void;
    readonly turn: () => void;
    readonly waiting: () => number;
} {
    let held: (() => void)[] = [];
    return {
        later: (_ms, then) => {
            held.push(then);
        },
        turn: () => {
            const now = held;
            held = [];
            for (const then of now) {
                then();
            }
        },
        waiting: () => held.length,
    };
}

const CREATE: Call = {
    arguments: { image: 'macos', name: 'dev' },
    call: 'machines.create',
    confirmed: { kind: 'name', name: 'dev' },
};

function rowsOf(drawn: PageRead): string {
    return JSON.stringify(drawn.state === 'read' ? drawn.document.blocks[0] : undefined);
}

describe('fetched', () => {
    // invariant: New machine of an image this Mac does not hold says its stages as they pass: the fetch of the image,
    // then the making of the machine, then none once the call ended; never a measure it does not have (plan amendment
    // 146, GUI-A3 (1)).
    test('new machine of an absent image says its fetch, then its making, then nothing once made', async () => {
        // Given - an engine that answers every call done, its images listed for New machine, its stages followed
        const calls: string[] = [];
        const engine: Engine = {
            ...asking().engine,
            act: async (call) => {
                calls.push(call.call);
                return await Promise.resolve({ says: 'done', state: 'done' as const });
            },
        };
        const framed = imaged(engine, listingOf(IMAGES).now, turning().later);
        framed.choices?.('machines.create', 'image', () => undefined);
        const stages: (Staged | undefined)[] = [];
        framed.stages?.((stage) => {
            stages.push(stage);
        });

        // When - New machine is made of the absent image
        await framed.act(CREATE);

        // Then - the fetch, then the making, then nothing, as the calls were made
        expect([calls, stages]).toStrictEqual([
            ['images.update', 'machines.create'],
            [
                undefined,
                { image: 'macos', machine: 'dev', step: 'fetch' },
                { image: 'macos', machine: 'dev', step: 'make' },
                undefined,
            ],
        ]);
    });

    // invariant: while a fetch runs, the open page Images reads the engine's images again at each turn of the window's
    // timer, so the engine's own word of the image is drawn while it is fetched; once every fetch ended, it is read once
    // more and no turn is left waiting.
    test('the open page Images is read again at each turn while a fetch runs, and once more when it ended', async () => {
        // Given - Images open over an engine whose calls wait, the window's timer turned by the proof
        const { engine, go, reached } = gated();
        const listing = listingOf(IMAGES);
        const timer = turning();
        const framed = imaged(engine, listing.now, timer.later);
        read(framed, 'around/images');
        const opened = listing.asked();

        // When - an image is fetched, the timer turned twice while it runs, then the fetch let go
        const fetched = framed.act({
            arguments: { image: 'macos' },
            call: 'images.update',
            confirmed: { kind: 'none' },
        });
        await reached;
        timer.turn();
        timer.turn();
        const during = listing.asked();
        go();
        await fetched;
        const after = listing.asked();
        timer.turn();

        // Then - read once open, twice more while it ran, once at its end, and nothing after
        expect([opened, during, after, listing.asked(), timer.waiting()]).toStrictEqual([
            1, 3, 4, 4, 0,
        ]);
    });

    test('an image the engine is fetching is said so on Images with no Fetch nor Delete, and New machine says it too', () => {
        // Given - an engine fetching macos
        const fetching: readonly Image[] = [
            { name: 'ubuntu-24.04', state: 'here', system: 'linux' },
            { name: 'macos', state: 'fetching', system: 'darwin' },
        ];
        const framed = imaged(asking().engine, listingOf(fetching).now, turning().later);
        const choices: unknown[] = [];

        // When - Images is read, and New machine asks its choices
        const drawn = rowsOf(read(framed, 'around/images'));
        framed.choices?.('machines.create', 'image', (heard) => {
            choices.push(heard);
        });

        // Then - macos is being fetched, offered no press, and New machine says so
        expect([
            drawn.includes('Being fetched'),
            drawn.includes('"image":"macos"'),
            drawn.includes('2 of 2 on this Mac'),
            choices,
        ]).toStrictEqual([
            true,
            false,
            false,
            [
                [
                    { label: 'ubuntu-24.04 · linux', value: 'ubuntu-24.04' },
                    { label: 'macos · darwin · being fetched', value: 'macos' },
                ],
            ],
        ]);
    });
});
