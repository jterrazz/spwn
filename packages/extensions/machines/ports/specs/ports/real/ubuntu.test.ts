import { newMachine } from '@spwn/core/engine/extensiontest';
import type { Machine } from '@spwn/core/engine/extensiontest';

import { failure, share, unbounded } from '../../../__tests__/ports/machines.ts';
import { audience } from '../../../contract/ports.ts';
import { declared } from '../../../internal/application/declaration.ts';
import { Ports } from '../../../internal/application/ports.ts';
import { firstLine, without } from '../../../internal/application/tailscale.ts';
import { listeners } from '../../../internal/domain/listeners.ts';
import { read } from '../../../internal/domain/tailnet.ts';
import { ports as drawn } from '../../../internal/infrastructure/page/ports.ts';

type Ran = { readonly errors: string; readonly exit: number; readonly output: string };

// value: what a real Ubuntu 24.04.5 answered on 2026-12-23, its Tailscale 1.106.6 running and signed in to no tailnet:
// `status` says so on its output, and each command that would serve or stop serving says the same words on its errors.
const status: Ran = { errors: '', exit: 1, output: 'Logged out.\n' };
const refused: Ran = { errors: 'Logged out.\n', exit: 1, output: '' };
const nothing: Ran = { errors: '', exit: 0, output: '{}\n' };
const listening =
    'LISTEN 0      5        0.0.0.0:8080 0.0.0.0:*\nLISTEN 0      5      127.0.0.1:3000 0.0.0.0:*\n';

// value: a machine whose Tailscale signs out once it was asked who it is, so what it serves next is refused in the
// words above. The line of a machine signed in is written here: none was recorded.
function leaving(asked: string[]): Machine {
    const signed: Ran = { errors: '', exit: 0, output: '100.64.0.9  box  admin@  linux  -\n' };
    return Object.assign(newMachine('box', declared({ bound: unbounded, drawn }), 'linux'), {
        run: async (_context: unknown, ...command: readonly string[]) => {
            const said = command.join(' ');
            asked.push(said);
            const known: Readonly<Record<string, Ran>> = {
                'tailscale serve status --json': nothing,
                'tailscale status': signed,
            };
            return await Promise.resolve(known[said] ?? refused);
        },
    });
}

describe('ubuntu', () => {
    test('the listeners, the tailnet and the sign-out a real Ubuntu says are read as it means them', () => {
        // Given - the three answers, as they were printed
        const found = listeners('linux', listening).map((one) => [one.port, one.on]);

        // Then - both ports are found, nothing is served, and the machine has no Tailscale of its own to share by
        expect(found).toStrictEqual([
            [3000, ['127.0.0.1']],
            [8080, ['*']],
        ]);
        expect(read(nothing.output).holds(3000)).toBe(false);
        expect(without(status)).toBe(true);
    });

    test.each([
        [audience.private, 'tailscale serve --bg --https 3000 http://127.0.0.1:3000'],
        [audience.public, 'tailscale funnel --bg --https 443 http://127.0.0.1:3000'],
    ])('a share %s its Tailscale refuses says its real words', async (to, wanted) => {
        // Given - a machine that signs out between the question and the share
        const p = new Ports(unbounded);
        const asked: string[] = [];

        // When - a port is shared
        const said = await failure(share(p, leaving(asked), '3000', to));

        // Then - the command the real one was asked ran, and its own words are the reason
        expect(asked).toContain(wanted);
        expect(said).toBe('ports.refused: box: Logged out.');
    });

    test.each([
        ['cut between two words', `no ${'word '.repeat(100)}`, `no ${'word '.repeat(38)}word…`],
        ['never cut inside a word', 'x'.repeat(5000), '…'],
        [
            'rid of what moves a terminal',
            '\u001B[31mNot\u001B[0m \u0007allowed\u009B2J\r\n',
            'Not allowed',
        ],
        [
            'followed by the page that lifts it',
            'Funnel is not enabled on your tailnet.\nTo enable, visit:\n\n\t https://login.tailscale.com/f/funnel?node=abc\n',
            'Funnel is not enabled on your tailnet. https://login.tailscale.com/f/funnel?node=abc',
        ],
        ['never followed by another page', 'No.\nSee https://example.com/tailscale.com/x\n', 'No.'],
    ])('a refusal of Tailscale is %s', (_as, errors, wanted) => {
        // Given - words Tailscale could write, made here and not recorded, then the line a refusal repeats
        const said = firstLine({ errors, exit: 1, output: '' });

        // Then - it is one line a person can read
        expect(said).toBe(wanted);
    });
});
