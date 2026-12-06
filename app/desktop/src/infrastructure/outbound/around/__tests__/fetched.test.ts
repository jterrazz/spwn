import type { PageRead } from '@spwn/core/extension/display';
import { describe, expect, test } from 'vitest';

import type { Acted, Call, Engine, Image } from '../../../../application/gateway/engine.ts';
import type { Operation } from '../../../../application/operations/state.ts';
import { imaged } from '../imaged.ts';
import { asking, IMAGES, listingOf, read } from './framed.fixtures.ts';

const FETCHING: Operation = {
    by: 'owner',
    call: 'images.update',
    cancellable: true,
    id: '0f',
    label: 'Fetching macos',
    started: 0,
    state: 'queued',
    steps: [],
    target: { kind: 'image', name: 'macos' },
};

// value: an engine that acks each call that lasts with its operation, then answers it done once let go.
function gated(): {
    readonly calls: string[];
    readonly engine: Engine;
    readonly go: () => void;
    readonly acked: Promise<void>;
} {
    const calls: string[] = [];
    const acked = Promise.withResolvers<undefined>();
    const answered = Promise.withResolvers<Acted>();
    return {
        acked: acked.promise,
        calls,
        engine: {
            ...asking().engine,
            act: async (call: Call, begun) => {
                calls.push(call.call);
                begun?.(FETCHING);
                acked.resolve(undefined);
                return await answered.promise;
            },
        },
        go: () => {
            answered.resolve({ says: 'done', state: 'done' });
        },
    };
}

function rowsOf(drawn: PageRead): string {
    return JSON.stringify(drawn.state === 'read' ? drawn.document.blocks[0] : undefined);
}

describe('fetched', () => {
    // invariant: Images follows a fetch by the engine's feed, not by a clock: it reads the images again once the engine
    // invariant: acks the fetch, so the image is said being fetched, and once more when it ended (LONG-ACTIONS 5.1).
    test('the open page Images is read again when a fetch is acked, and once more when it ended', async () => {
        // Given - Images open over an engine that acks the fetch and holds it until let go
        const { acked, engine, go } = gated();
        const listing = listingOf(IMAGES);
        const framed = imaged(engine, listing.now);
        read(framed, 'around/images');
        const opened = listing.asked();
        const begun: string[] = [];

        // When - an image is fetched, acked, then let go
        const fetched = framed.act(
            { arguments: { image: 'macos' }, call: 'images.update', confirmed: { kind: 'none' } },
            (operation) => {
                begun.push(operation.id);
            },
        );
        await acked;
        const during = listing.asked();
        go();
        await fetched;

        // Then - read once open, once at the ack, once at its end; the caller was told the operation begun
        expect([opened, during, listing.asked(), begun]).toStrictEqual([1, 2, 3, ['0f']]);
    });

    test('new machine is the engine’s alone: nothing is fetched by the window, and its operation is handed on', async () => {
        // Given - an engine that acks every call that lasts
        const { engine, go, calls } = gated();
        const framed = imaged(engine, listingOf(IMAGES).now);
        framed.choices?.('machines.create', 'image', () => undefined);
        const begun: string[] = [];

        // When - New machine is made of the absent image
        const made = framed.act(
            {
                arguments: { image: 'macos', name: 'dev' },
                call: 'machines.create',
                confirmed: { kind: 'name', name: 'dev' },
            },
            (operation) => {
                begun.push(operation.id);
            },
        );
        go();
        await made;

        // Then - the make alone, its operation told
        expect([calls, begun]).toStrictEqual([['machines.create'], ['0f']]);
    });

    test('an image the engine is fetching is said so on Images with no Fetch nor Delete, and New machine says it too', () => {
        // Given - an engine fetching macos
        const fetching: readonly Image[] = [
            { name: 'ubuntu-24.04', state: 'here', system: 'linux' },
            { name: 'macos', state: 'fetching', system: 'darwin' },
        ];
        const framed = imaged(asking().engine, listingOf(fetching).now);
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
