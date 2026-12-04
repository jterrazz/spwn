import { describe, expect, test } from 'vitest';

import type { Call } from '../../../../application/gateway/engine.ts';
import { done, unmade } from '../said.ts';

function made(call: string, target?: string): Call {
    return {
        arguments: {},
        call,
        confirmed: { kind: 'name', name: 'dev' },
        ...(target === undefined ? {} : { target }),
    };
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

    test('a call no engine answered says nothing was done, on what, and why', () => {
        // Given - a start of lab no engine answered

        // When - it is said
        const said = unmade(made('machines.start', 'lab'), 'no such file');

        // Then - in the window's words, never the call's name
        expect(said).toBe('Nothing was done on lab: the engine did not answer (no such file).');
    });
});
