import {
    exit,
    exitFailure,
    exitUsage,
    failed,
    FailureError,
    notFound,
    refused,
} from '../failure.ts';
import { from, Mode, unexpected } from '../mode.ts';

const full = new Mode({
    code: 'disk.full',
    repair: 'free some space',
    type: refused,
    when: 'the disk is full',
});

describe('failure', () => {
    test('testTheExitCodeComesFromTheType', () => {
        // Given - the three types a person reads a failure by

        // Then - each exits by the code its type says
        expect([refused, notFound, failed].map((type) => exit(type))).toStrictEqual([
            exitUsage,
            exitUsage,
            exitFailure,
        ]);
    });

    test('a suggestion keeps the names in it, one written as a command included', () => {
        // Given - a failure whose suggestion names a machine a person named
        const suggestion = 'the name spwn mini';

        // Then - it is said as it was composed
        expect(full.of('data', suggestion).repair).toBe(
            'try the name spwn mini, or free some space',
        );
    });

    test('testAnErrorReadsAsItsCodeSubjectAndCause', () => {
        // Given - a failure about some data, because of a cause
        const error = full.because('data', new Error('no space left'));

        // Then - it reads as its code, its subject and its cause
        expect([error.error(), error.message]).toStrictEqual([
            'disk.full: data: no space left',
            'disk.full: data: no space left',
        ]);
    });

    test('testFromKeepsADeclaredFailureAndNamesTheRest', () => {
        // Given - a declared failure wrapped by another error, and a plain error
        const wrapped = new Error('while saving', { cause: full.of('data') });

        // Then - the declared one is kept through the wrapper, and the plain one is named unexpected
        expect([from(wrapped).mode.code, from(new Error('boom')).mode.code]).toStrictEqual([
            full.code,
            unexpected.code,
        ]);
    });

    test('a failure screens its subject and its cause', () => {
        // Given - a failure whose subject and cause hold a password in a URL
        const error = full.because(
            'https://bot:hunter2@host/x',
            new Error('said https://bot:hunter2@host/x'),
        );

        // Then - no word of it holds the password
        expect(error.message).toBe(
            'disk.full: https://withheld@host/x: said https://withheld@host/x',
        );
    });

    test('a failure printed as a log prints it shows no word of its cause in clear', () => {
        // Given - a failure because of an error that holds a password, inside a failure that holds it again
        const inner = full.because('data', new Error('said https://bot:hunter2@host/x'));
        const outer = full.because(
            'again',
            new Error(`asked twice: ${inner.message}`, { cause: inner }),
        );

        // Then - an inspector, as console.error and an uncaught error's log print it, shows no password
        const printed = [Bun.inspect(inner), Bun.inspect(outer), Bun.inspect({ failure: outer })];
        expect(printed.filter((text) => text.includes('hunter2'))).toStrictEqual([]);
        expect(from(outer.unwrap()).mode.code).toBe(full.code);
    });

    test('a failure holds its subject screened', () => {
        // Given - a failure made directly about a URL that holds a password
        const error = new FailureError(full, 'https://bot:hunter2@host/x');

        // Then - its subject is the screened one
        expect(error.subject).toBe('https://withheld@host/x');
    });

    test('a refusal echoes a name of a megabyte cut to 4096 characters and an ellipsis, on a whole character, and a name of 4096 whole', () => {
        // Given - a machine of a name of a megabyte, one of 5000 characters of two code units each, and one of 4096
        const huge = 'm'.repeat(1024 * 1024);
        const astral = '𝔪'.repeat(5000);
        const fits = 'n'.repeat(4096);

        // When - each is refused
        const refusals = [huge, astral, fits].map((name) => full.of(name));

        // Then - each sentence echoes 4096 characters, then an ellipsis; the failure keeps its name whole
        expect(refusals.map((one) => one.error())).toStrictEqual([
            `disk.full: ${'m'.repeat(4096)}…`,
            `disk.full: ${'𝔪'.repeat(4096)}…`,
            `disk.full: ${fits}`,
        ]);
        expect(refusals[0]?.subject.length).toBe(huge.length);
    });

    test('a secret the echo would cut is screened before the cut, so no part of it is said', () => {
        // Given - a private key that starts inside the echo and ends past it
        const words = ['PRIVATE', 'KEY'].join(' ');
        const body = 'b3Blbn'.repeat(1000);
        const key = `-----BEGIN OPENSSH ${words}-----\n${body}\n-----END OPENSSH ${words}-----`;
        const error = full.of(`key=${key}`);

        // Then - neither its message nor its subject holds a byte of it
        expect(`${error.message} ${error.subject}`).not.toContain('b3Blbn');
    });
});
