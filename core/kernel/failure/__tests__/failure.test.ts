import { describe, expect, test } from 'bun:test';

import * as failure from '../failure.ts';

const full = new failure.Mode({
    code: 'disk.full',
    repair: 'free some space',
    type: failure.refused,
    when: 'the disk is full',
});

describe('failure', () => {
    test('TestTheExitCodeComesFromTheType', () => {
        // Given - the three types a person reads a failure by

        // Then - each exits by the code its type says
        expect([failure.refused, failure.notFound, failure.failed].map((type) => failure.exit(type))).toEqual([
            failure.exitUsage,
            failure.exitUsage,
            failure.exitFailure,
        ]);
    });

    test('TestAnErrorReadsAsItsCodeSubjectAndCause', () => {
        // Given - a failure about some data, because of a cause
        const error = full.because('data', new Error('no space left'));

        // Then - it reads as its code, its subject and its cause
        expect(error.error()).toBe('disk.full: data: no space left');
        expect(error.message).toBe('disk.full: data: no space left');
    });

    test('TestFromKeepsADeclaredFailureAndNamesTheRest', () => {
        // Given - a declared failure wrapped by another error, and a plain error
        const wrapped = new Error('while saving', { cause: full.of('data') });

        // Then - the declared one is kept through the wrapper, and the plain one is named unexpected
        expect([failure.from(wrapped).mode.code, failure.from(new Error('boom')).mode.code]).toEqual([
            full.code,
            failure.unexpected.code,
        ]);
    });

    test('a failure screens its subject and its cause', () => {
        // Given - a failure whose subject and cause hold a password in a URL
        const error = full.because('https://bot:hunter2@host/x', new Error('said https://bot:hunter2@host/x'));

        // Then - no word of it holds the password
        expect(error.message).toBe('disk.full: https://withheld@host/x: said https://withheld@host/x');
    });
});
