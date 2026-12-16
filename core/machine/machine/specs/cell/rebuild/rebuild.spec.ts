import { chmodSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import type { Inside } from '../../../../hypervisor/specs/__setup__/technology.adapter.ts';
import { knownHosts } from '../../../internal/domain/ssh.ts';
import { made, ran } from '../../__setup__/pinned.ts';
import { rebuilding } from '../../__setup__/rebuilding.ts';
import { sudoer } from '../../__setup__/sudoer.ts';
import { integration } from '../cell.specification.ts';

// invariant: only the replacement's key generation script runs in the cell, with the cell directory as its SSH folder.
function inside(place: string): Inside {
    return async (_name, words) => {
        if (words[0] === 'as-root' && words[1] === '/bin/sh' && words.at(-1) === '/etc/ssh') {
            const [exit, output] = ran([...words.slice(1, -1), place], place);
            return { exit, output };
        }
        const output =
            words[0] === '/bin/cat'
                ? readFileSync(join(place, 'ssh_host_ed25519_key.pub'), 'utf8')
                : '';
        return await Promise.resolve({ exit: 0, output });
    };
}

describe('rebuild', () => {
    test('the rebuilt guest answers real ssh under the replacement pin alone', async () => {
        // Given - a clone with its inherited host key and an sshd in the cell
        const result = await integration.call(async ({ cell }) => {
            const place = cell.folder('rebuild');
            const old = made(place, 'ssh_host_ed25519_key', ['-t', 'ed25519']);
            made(place, 'user', ['-t', 'ed25519']);
            const { technology, host, context, rebuild } = rebuilding(true, old);
            host.root = sudoer;
            technology.inside = inside(place);
            const [exit] = await rebuild();
            const [record] = await host.book.get(context, 'dev');
            const proxy = join(place, 'proxy');
            writeFileSync(
                proxy,
                `#!/bin/sh
exec /usr/sbin/sshd -i -f /dev/null -h '${place}/ssh_host_ed25519_key' -o UsePAM=no -o StrictModes=no -o AuthorizedKeysFile='${place}/user.pub' -o PidFile=none -o PrintMotd=no 2>/dev/null
`,
            );
            chmodSync(proxy, 0o700);
            const known = join(place, 'known_hosts');
            const attempts = [old, record?.host_key ?? ''].map((hostKey) => {
                writeFileSync(known, knownHosts([{ hostKey, name: 'dev' }]));
                const [status, output] = ran(
                    [
                        '/usr/bin/ssh',
                        '-F',
                        '/dev/null',
                        '-o',
                        'BatchMode=yes',
                        '-o',
                        'StrictHostKeyChecking=yes',
                        '-o',
                        'GlobalKnownHostsFile=/dev/null',
                        '-o',
                        `UserKnownHostsFile=${known}`,
                        '-o',
                        `ProxyCommand=${proxy}`,
                        '-i',
                        join(place, 'user'),
                        'dev',
                        'printf ready',
                    ],
                    place,
                );
                return [status, output === 'ready'];
            });
            return { attempts, exit };
        });
        // Then - only the pin read at the new boot admits a command
        expect(result.value).toStrictEqual({
            attempts: [
                [255, false],
                [0, true],
            ],
            exit: 0,
        });
    });
});
