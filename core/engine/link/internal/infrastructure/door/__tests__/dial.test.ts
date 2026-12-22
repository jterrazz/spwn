import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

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
});
