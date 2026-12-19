import { PassThrough } from 'node:stream';
import type { Readable } from 'node:stream';

import { background } from '../../../../../../kernel/confirmation/context.ts';
import { carried } from '../carry.ts';
import { outcome, pair } from './__setup__/held.ts';

const reset = Object.assign(new Error('read ECONNRESET'), { code: 'ECONNRESET' });

describe('carry', () => {
    // invariant: a session carried between a socket and a stream ends when either side errors, as a peer reset does, and
    // the process is told nothing: no error is left unheard on either.
    test.each<[string, (near: Readable, input: Readable) => void]>([
        [
            'the socket',
            (near) => {
                near.emit('error', reset);
            },
        ],
        [
            'the input',
            (_near, input) => {
                input.emit('error', reset);
            },
        ],
    ])('a reset of %s ends the carry and not the process', async (_name, strike) => {
        // Given - a session carried between a socket on loopback and a stream
        const [near, far] = await pair();
        const input = new PassThrough();
        const output = new PassThrough();
        const ended = outcome(carried(background(), near, input, output));

        // When - the side named is reset
        strike(near, input);
        const result = await ended;

        // Then - the carry ended with nothing thrown, the socket is closed, and no listener of the carry is left
        expect(result).toBeUndefined();
        expect([
            near.destroyed,
            near.listenerCount('error'),
            input.listenerCount('error'),
        ]).toStrictEqual([true, 0, 0]);
        far.destroy();
    });
});
