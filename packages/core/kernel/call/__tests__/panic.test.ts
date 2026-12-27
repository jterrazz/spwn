import assert from 'node:assert';
import { readFileSync } from 'node:fs';

import { background } from '../../confirmation/context.ts';
import { refused } from '../../failure/failure.ts';
import { from, Mode } from '../../failure/mode.ts';
import { wire } from '../../schema/schema.ts';
import { bind, isPanic, undeclared } from '../call.ts';

const full = new Mode({
    code: 'disk.full',
    repair: 'free some space',
    type: refused,
    when: 'the disk is full',
});

// value: an error as the platform throws it on I/O: Bun's fetch, a refused connection, a file not found.
function platform(message: string, code: string): TypeError {
    return Object.assign(new TypeError(message), { code });
}

// value: what a function throws, as the platform throws it.
function thrownBy(run: () => unknown): unknown {
    try {
        run();
        return undefined;
    } catch (error) {
        return error;
    }
}

const secretish = 'hunter2-the-plain-text';

describe('panic', () => {
    test('a panic is what no code threw on purpose, never an error of the platform or a failure', () => {
        // Given - what a call may throw: a value, a slip of the code, the platform's errors, a failure, wrapped
        const thrown: readonly (readonly [string, unknown])[] = [
            ['a value that is no error', 'boom'],
            ['a slip of the code', new TypeError('x is not a function')],
            ['a range slip', new RangeError('Invalid array length')],
            ['fetch failed', platform('fetch failed', 'ConnectionRefused')],
            ['a file not found', Object.assign(new Error('no such file'), { code: 'ENOENT' })],
            ['an abort', new DOMException('the call was aborted', 'AbortError')],
            ['a failure', full.of('data')],
            [
                'a slip that holds a failure',
                new TypeError('while saving', { cause: full.of('data') }),
            ],
            [
                'readFileSync(undefined)',
                thrownBy(() => {
                    Reflect.apply(readFileSync, undefined, [undefined]);
                }),
            ],
            [
                'Buffer.from(5)',
                thrownBy(() => {
                    Reflect.apply(Buffer.from.bind(Buffer), undefined, [5]);
                }),
            ],
            ['Buffer.alloc(-1)', thrownBy(() => Buffer.alloc(-1))],
            [
                'assert.strictEqual',
                thrownBy(() => {
                    assert.strictEqual(secretish, 'x');
                }),
            ],
        ];

        // Then - only the value and the slips of the code are panics, the platform's argument slips (ERR_) included
        expect(thrown.map(([what, value]) => [what, isPanic(value)])).toStrictEqual([
            ['a value that is no error', true],
            ['a slip of the code', true],
            ['a range slip', true],
            ['fetch failed', false],
            ['a file not found', false],
            ['an abort', false],
            ['a failure', false],
            ['a slip that holds a failure', false],
            ['readFileSync(undefined)', true],
            ['Buffer.from(5)', true],
            ['Buffer.alloc(-1)', true],
            ['assert.strictEqual', true],
        ]);
    });

    test('an error of the platform a call did not declare is an undeclared failure', async () => {
        // Given - a call whose I/O fails as the platform says
        const fetching = bind(
            {
                answers: wire.any(),
                errors: [],
                example: 'specimen fetch',
                inputs: {},
                mark: 'reads',
                name: 'specimen.fetch',
                summary: 'Fetch.',
            },
            async () => {
                throw platform('fetch failed', 'ConnectionRefused');
            },
        );
        let failed: unknown;
        try {
            await fetching.invoke(background(), '');
        } catch (error) {
            failed = error;
        }

        // Then - it is told as a failure the call owes a declaration, never as Spwn broken
        expect(from(failed).mode.code).toBe(undeclared.code);
    });
});
