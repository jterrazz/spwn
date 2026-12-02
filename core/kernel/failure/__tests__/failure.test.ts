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
});
