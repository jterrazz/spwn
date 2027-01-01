import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { background, withCancel } from '../../../../../../kernel/confirmation/context.ts';
import { UnansweredError } from '../../../application/gateway/transport.ts';
import { dial } from '../dial.ts';
import { answer } from '../door.ts';
import type { Door } from '../door.ts';
import { book, Held, outcome, pair } from './support/held.ts';
import { hostile } from './support/slowed.ts';

// value: a folder of the proof's own under the short temporary folder, so a socket's path stays under 104 bytes.
function scratch(): string {
    return mkdtempSync(join(tmpdir(), 'link-apart-'));
}

// invariant: a dial and a guest dial log in with the device key handed and nothing else: no agent of the owner is
// asked, whether his environment names one or his ssh configuration does, and none of his keys is opened.
describe('dial', () => {
    test("a dial and a guest dial open none of the owner's keys and ask none of his agents", async () => {
        // Given - a home that holds the owner's keys, each a pipe that holds whoever opens it, and his two agents
        const home = scratch();
        const ssh = join(home, '.ssh');
        const state = join(home, '.local/state/other-agent');
        mkdirSync(ssh, { recursive: true });
        mkdirSync(state, { recursive: true });
        const keys = ['id_ed25519', 'id_ecdsa', 'id_rsa', 'id_ed25519.pub'].map((one) =>
            join(ssh, one),
        );
        const piped = Bun.spawnSync(['/usr/bin/env', 'mkfifo', ...keys], {
            env: { PATH: '/usr/bin:/bin' },
        });
        writeFileSync(
            join(ssh, 'config'),
            'Host *\n    IdentityAgent ~/.local/state/other-agent/agent.sock\n',
        );
        let asked = 0;
        const agents = [join(home, 'agent'), join(state, 'agent.sock')].map((unix) =>
            Bun.listen({
                socket: {
                    data: () => undefined,
                    open: () => {
                        asked += 1;
                    },
                },
                unix,
            }),
        );

        // When - a far Mac and a guest are dialed in a program of its own, under that home and that environment
        const child = Bun.spawn(
            [process.execPath, join(import.meta.dir, '__fixtures__/apart.ts')],
            {
                env: { HOME: home, PATH: '/usr/bin:/bin', SSH_AUTH_SOCK: join(home, 'agent') },
                stderr: 'pipe',
                stdout: 'pipe',
                timeout: 30_000,
            },
        );
        const said = await new Response(child.stdout).text();
        const ended = await child.exited;
        for (const agent of agents) {
            agent.stop(true);
        }
        rmSync(home, { force: true, recursive: true });

        // Then - the far Mac was reached and the guest refused, held by no pipe, and no agent was asked
        expect([piped.exitCode, ended, said.trim(), asked]).toStrictEqual([
            0,
            0,
            'done reached refused',
            0,
        ]);
    });

    // invariant: cancelling an ask ends the connection, and nothing on it says so to the far Mac: what it asked runs
    // on there, so the asker is told its answer never came, and is never told it was refused.
    test('a send cancelled while the far door works is unanswered, and the work it asked goes on to its end', async () => {
        // Given - a door whose one act waits to be let on, and a dialed link that asks it
        const context = background();
        const mini = new Held();
        const studio = new Held();
        const began = Promise.withResolvers<undefined>();
        const on = Promise.withResolvers<undefined>();
        const did: string[] = [];
        const door: Door = {
            key: mini.key,
            recognize: book(studio),
            serve: async () => {
                began.resolve(undefined);
                await on.promise;
                did.push('done');
                return Buffer.from('done');
            },
        };
        const [near, far] = await pair();
        const answered = outcome(answer(door, context, far));
        const way = await dial(context, near, studio.key, mini.fingerprint);
        const [asking, cancel] = withCancel(context);
        const sent = outcome(way.send(asking, Buffer.from('an act')));
        await began.promise;

        // When - the asker cancels while the act runs, then the act is let on
        cancel();
        const said = await sent;
        const before = [...did];
        on.resolve(undefined);
        await answered;

        // Then - the ask is unanswered, not refused, and the act the far Mac began was done
        expect(said).toBeInstanceOf(UnansweredError);
        expect([before, did]).toStrictEqual([[], ['done']]);
    });

    // invariant: a paired Mac that turned hostile ends its own connection, and never holds this program: the library loops
    // for ever on packets of no byte.
    test('a paired Mac that asks for packets of no byte is ended with why', async () => {
        // Given - a door, and a Mac it knows whose library asks for packets of no byte
        const context = background();
        const mini = new Held();
        const studio = new Held();
        const [near, far] = await pair();

        // When - it opens the link
        const answered = outcome(answer({ key: mini.key, recognize: book(studio) }, context, far));
        const dialed = await hostile(
            async () => await outcome(dial(context, near, studio.key, mini.fingerprint)),
        );

        // Then - its connection is ended with why, and it has no link
        expect(String(await answered)).toContain(
            'the connection was ended, since the other side asked for packets of 0 bytes',
        );
        expect(dialed).toBeInstanceOf(Error);
    });
});
