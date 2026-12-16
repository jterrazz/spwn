import { chmodSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { knownHosts } from '../../../internal/domain/ssh.ts';
import { made, ran } from '../../__setup__/pinned.ts';
import { rebuilding } from '../../__setup__/rebuilding.ts';
import { integration } from '../cell.specification.ts';

describe('rebuild', () => {
    test('the rebuilt guest answers real ssh under the replacement pin alone', async () => {
        // Given - a guest with a fresh host key and an sshd in the cell
        const result = await integration.call(async ({ cell }) => {
            const place = cell.folder('rebuild');
            const old = made(place, 'old', ['-t', 'ed25519']);
            const next = made(place, 'next', ['-t', 'ed25519']);
            made(place, 'user', ['-t', 'ed25519']);
            const { technology, host, context, rebuild } = rebuilding(true, old);
            technology.answers('/bin/cat', { exit: 0, output: `${next}\n` });
            const [exit] = await rebuild();
            const [record] = await host.book.get(context, 'dev');
            const proxy = join(place, 'proxy');
            writeFileSync(
                proxy,
                `#!/bin/sh
exec /usr/sbin/sshd -i -f /dev/null -h '${place}/next' -o UsePAM=no -o StrictModes=no -o AuthorizedKeysFile='${place}/user.pub' -o PidFile=none -o PrintMotd=no 2>/dev/null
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
