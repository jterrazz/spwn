import { describe, expect, test } from 'vitest';

import type { Call } from '../../../../application/gateway/engine.ts';
import { nextEngine } from '../engine.ts';
import { CANCELLED_SAYS, done, unmade } from '../said.ts';
import type { Heard, Transport } from '../watched.ts';

// value: an engine whose every call is held until a proof tells it what to say.
function holding(): { readonly told: ((heard: Heard) => void)[]; readonly transport: Transport } {
    const told: ((heard: Heard) => void)[] = [];
    return {
        told,
        transport: (_call, _input, tell) => {
            told.push(tell);
            return () => undefined;
        },
    };
}

function line(value: unknown): Heard {
    return { kind: 'line', line: JSON.stringify(value) };
}

function made(call: string, target?: string): Call {
    return {
        arguments: {},
        call,
        confirmed: { kind: 'name', name: 'dev' },
        ...(target === undefined ? {} : { target }),
    };
}

// value: a call made on nothing named, answered with a yes.
function yes(call: string): Call {
    return { arguments: {}, call, confirmed: { kind: 'yes' } };
}

describe('said', () => {
    test('what a call of a machine became is said in the window words, never by the name of the call', () => {
        // Given - a start, a stop and a delete of qa3-linux, dev made, and a call of an extension on lab

        // When - each is said done
        const said = [
            done(made('machines.start', 'qa3-linux')),
            done(made('machines.stop', 'qa3-linux')),
            done(made('machines.delete', 'qa3-linux')),
            done(made('machines.create')),
            done(made('ports.share', 'lab')),
        ];

        // Then - each as the owner reads it, with no word of code
        expect(said).toStrictEqual([
            'qa3-linux is running.',
            'qa3-linux is stopped.',
            'qa3-linux is deleted.',
            'dev is made, and stopped.',
            'Done on lab.',
        ]);
    });

    test('a call made on nothing named says what it did with no word of code, never "Done on This Mac" (F3)', () => {
        // Given - the setup of this Mac and a call of an extension, each made on nothing named with a yes

        // When - each is said done, and each said not answered
        const said = [
            done(yes('setup.own')),
            done(yes('ports.share')),
            unmade(yes('ports.share'), 'no such file'),
        ];

        // Then - in the window's words, with no "This Mac" spelled as a name
        expect(said).toStrictEqual([
            'Set up: Spwn runs machines of its own in this account.',
            'Done.',
            'Nothing was done: the engine did not answer (no such file).',
        ]);
    });

    test('a call no engine answered says nothing was done, on what, and why', () => {
        // Given - a start of lab no engine answered

        // When - it is said
        const said = unmade(made('machines.start', 'lab'), 'no such file');

        // Then - in the window's words, never the call's name
        expect(said).toBe('Nothing was done on lab: the engine did not answer (no such file).');
    });

    // invariant: the Guide's Save the name says the name the engine kept, never "Done" for nothing: an answer that
    // holds no name the engine kept is said not saved (QA-FINAL's R9).
    test('saving the name says the name the engine kept, and an answer that holds none says it was not saved', async () => {
        // Given - the Guide's name saved twice, the engine answering once with the name it kept, once with none
        const on = holding();
        const engine = nextEngine(on.transport, { after: () => () => undefined });
        const naming = {
            arguments: { name: 'qaf-mini' },
            call: 'setup.init',
            confirmed: { kind: 'none' },
        } as const;
        const saved = engine.act(naming);
        const empty = engine.act(naming);

        // When - the engine answers each
        on.told[0]?.(
            line({ answer: { folders: ['/h/.local/share/spwn-next'], name: 'qaf-mini' } }),
        );
        on.told[1]?.(line({ answer: {} }));

        // Then - the first names this Mac, the second says the name was not saved
        await expect(saved).resolves.toStrictEqual({
            says: 'This Mac is named qaf-mini in Spwn.',
            state: 'done',
        });
        await expect(empty).resolves.toStrictEqual({
            state: 'refused',
            why: 'The name was not saved: the engine answered without the name it keeps.',
        });
    });

    test('a make the owner cancelled ends in plain words, whether it was cancelled while it ran or before', async () => {
        // Given - two makes asked of the engine
        const { told, transport } = holding();
        const engine = nextEngine(transport, { after: () => () => undefined });
        const ran = engine.act(made('machines.create'));
        const queued = engine.act(made('machines.create'));

        // When - the engine says the first was cancelled while it ran, the second before it ran
        told[0]?.(
            line({
                failure: {
                    code: 'engine.cancelled',
                    subject: 'machines.create',
                    when: 'the operation was cancelled while it ran, and what it had begun was taken back',
                },
            }),
        );
        told[1]?.(
            line({
                failure: {
                    code: 'engine.cancelled-queued',
                    subject: 'machines.create',
                    when: 'the operation was cancelled before it ran, so it did nothing',
                },
            }),
        );

        // Then - both say they were cancelled as the owner asked, never the engine's code or its call
        const cancelled = { says: CANCELLED_SAYS, state: 'done' };
        await expect(Promise.all([ran, queued])).resolves.toStrictEqual([cancelled, cancelled]);
        expect(CANCELLED_SAYS).toBe('Cancelled, as you asked: nothing of it was kept.');
    });
});
