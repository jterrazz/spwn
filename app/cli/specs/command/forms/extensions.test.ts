import { describe, expect, test } from 'vitest';

import { pipe, write } from '../../../infrastructure/outbound/terminal/terminal.ts';
import { present } from '../../../presentation/presenter/presenters.ts';

// value: what a pipe reads of the state of the extensions, or that nothing drew it.
function said(document: unknown): string {
    const view = present('extensions.state', document);
    return view === undefined ? 'undrawn' : write(pipe, view);
}

describe('extensions', () => {
    // invariant: the state of the extensions is one short row each; what turning one off would do, and the choices beneath,
    // are said once, under an extension asked alone.
    test('the state of the extensions is one short row each, and one asked alone says the rest', () => {
        // Given - storage off by its own choice, and ports whose file is gone
        const storage = {
            choices: { default: 'on', switch: 'off' },
            from: 'switch',
            name: 'storage',
            off: ['storage is already off on dev'],
            state: 'off',
        };
        const ports = { name: 'ports', says: 'the file is gone', state: 'unread' };
        const state = { file: '', machine: 'dev', stopped: false, unread: [] };

        // When - both are said to a pipe, then storage asked alone
        const told = [[storage, ports], [storage]].map((extensions) =>
            said({ ...state, extensions }),
        );

        // Then - the rows stay short, why one is not read is under them, and one alone says the rest
        const head = 'machine\tdev\nstopped\tno\nunread\nnone\nextensions\n';
        expect(told).toStrictEqual([
            `${head}storage\toff\tswitch\nports\tunread\t\nports: the file is gone\n`,
            `${head}storage\toff\tswitch\nturning it off\nstorage is already off on dev\nchoices\ndefault\ton\nswitch\toff\n`,
        ]);
    });
});
