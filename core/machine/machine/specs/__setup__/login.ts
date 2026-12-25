import { chmodSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { login } from '../../composition.ts';

// value: what a chain of a cell or a contract hands: folders of its own on a real file system.
export interface Folders {
    readonly folder: (name: string) => string;
}

// value: what the real ssh did with each login's words: how it ended, and the machine its configuration's proxy was
// asked to reach, in order.
export type Dialed = { readonly dialed: readonly string[]; readonly exits: readonly number[] };

// value: a configuration of Spwn's own shape for the machine `build`, whose way there is a proxy of the chain's own that
// writes the name ssh asked for and ends, so nothing is dialed, no key is offered and no host key is learned.
function configured(place: string): string {
    const proxy = join(place, 'proxy');
    writeFileSync(proxy, `#!/bin/sh\nprintf '%s\\n' "$1" >> '${join(place, 'dialed')}'\nexit 1\n`);
    chmodSync(proxy, 0o755);
    const config = join(place, 'config');
    writeFileSync(
        config,
        [
            'Host build',
            '  HostName 192.0.2.1',
            `  ProxyCommand '${proxy}' %n`,
            `  UserKnownHostsFile '${join(place, 'known_hosts')}'`,
            '  StrictHostKeyChecking yes',
            '  BatchMode yes',
            '  IdentitiesOnly yes',
            '  IdentityAgent none',
            '',
        ].join('\n'),
    );
    return config;
}

// invariant: the words `login` gives are run by the system's own ssh as they are, with an environment given whole whose
// home is the chain's folder, so the owner's ssh files, agent and keys are never reached: a session and a command whose
// words a shell would read as more, each against Spwn's own configuration.
export function dialedByTheRealSsh(folders: Folders): Dialed {
    const place = folders.folder('spwn-login');
    const reached = { address: '192.0.2.1', config: configured(place), machine: 'build' };
    const exits = [
        login(reached, undefined),
        login(reached, ['sh', '-c', 'exit 7', '$(id)', "it's", '--help', '']),
    ].map(
        (words) =>
            Bun.spawnSync([...words], {
                env: { HOME: place, PATH: '/usr/bin:/bin' },
                stderr: 'pipe',
                stdin: 'ignore',
                stdout: 'pipe',
            }).exitCode ?? -1,
    );
    const dialed = join(place, 'dialed');
    return {
        dialed: existsSync(dialed) ? readFileSync(dialed, 'utf8').split('\n').filter(Boolean) : [],
        exits,
    };
}
