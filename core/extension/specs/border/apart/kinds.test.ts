import { example } from '@spwn/extensions/example';

import { newMachine, scoped } from '../../../../engine/specs/extensiontest/__setup__/suite.ts';
import { background } from '../../../../kernel/confirmation/context.ts';
import { homeFiles, kindOf, wire } from '../../../index.ts';
import type { Extension } from '../../../index.ts';

async function said(promise: Promise<unknown>): Promise<string> {
    try {
        await promise;
        return 'answered';
    } catch (error) {
        return error instanceof Error ? error.message : String(error);
    }
}

// value: a second extension beside the specimen, with a kind, a history and a folder of the home of its own.
const other: Extension = {
    histories: [{ description: 'Its notes.', keeps: 2, name: 'notes' }],
    home: ['other-cache'],
    kinds: [kindOf(wire.document('', { says: wire.text() }), 'note', new Map())],
    name: 'other',
    summary: 'Another extension.',
};

describe('kinds', () => {
    test('(b) an extension reads no kind, history or folder of the home of another', async () => {
        // Given - the specimen granted the files of the home, on a machine that holds the other extension too
        const e: Extension = { ...example(), grants: [homeFiles], home: ['cache'] };
        const handle = scoped(e, newMachine('dev', e));
        scoped(other, newMachine('dev', other));

        // When - the specimen reaches the kind, the history and the folder the other declares
        const reached = [
            await said(handle.entries(background(), 'note')),
            await said(handle.history(background(), 'notes')),
            await said(handle.remember(background(), 'notes', '{}')),
            await said(handle.read(background(), 'other-cache', 'a.txt')),
        ];

        // Then - each is refused as one the specimen did not declare
        expect(reached).toStrictEqual([
            'extension.not-granted: example: the kind note',
            'extension.not-granted: example: the history notes',
            'extension.not-granted: example: the history notes',
            'extension.not-granted: example: the folder of the home other-cache',
        ]);
    });
});
