import { describe, expect, test } from 'vitest';

import { pipe, write } from '../../../infrastructure/outbound/terminal/terminal.ts';
import { present } from '../../../presentation/presenter/presenters.ts';

// value: what a pipe reads of the answer of a call of the extensions, or that nothing drew it.
function said(document: unknown, call = 'extensions.state'): string {
    const view = present(call, document);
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

    test('a wide off is one row for each machine, and one that still holds says why and how to ask it again', () => {
        // Given - awake turned off everywhere: This Mac still holds its lid, dev keeps its own choice, studio is linked
        const mac = { changes: true, from: 'all', machine: 'This Mac', state: 'off' };
        const dev = {
            changes: false,
            from: 'switch',
            machine: 'dev',
            says: 'its own choice is kept',
            state: 'on',
        };
        const answer = (first: unknown): unknown => ({
            extension: 'awake',
            on: false,
            widely: { beyond: ['studio'], machines: [first, dev] },
        });

        // When - it is said to a pipe, then as it is once This Mac let go, then with its file gone
        const holds = said(answer({ ...mac, held: 'the lid is still held' }), 'extensions.off');
        const free = said(answer(mac), 'extensions.off');
        const gone = {
            changes: false,
            machine: 'This Mac',
            says: 'the file is gone',
            state: 'unread',
        };
        const unread = said(answer(gone), 'extensions.off');

        // Then - the row says it still holds, the last line asks again, as for one not read; once it let go, neither is said
        const rest =
            'dev\tstays on\tits own choice is kept\nstudio\tleft out\ta linked Mac keeps its own choices\n';
        expect([holds, free, unread]).toStrictEqual([
            `extension\tawake\nThis Mac\tturned off\tstill holds: the lid is still held\n${rest}ask again: \`spwn-next extensions off awake --all\`\n`,
            `extension\tawake\nThis Mac\tturned off\t\n${rest}`,
            `extension\tawake\nThis Mac\tunread\tthe file is gone\n${rest}ask again: \`spwn-next extensions off awake --all\`\n`,
        ]);
    });
});
