import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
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

const key = 'ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIKdHCmQ1nX6E1rIw7Bp4Ag8Fz2uJ3c5Wl3P5vXy5S8bN';

// value: what the words of a machine that reaches another by its door, in a folder whose name a shell would read as
// more, must be to the real ssh, line by line as `ssh -G` says them.
const held = (place: string): readonly string[] => [
    'user admin',
    'hostkeyalias lab',
    `identityagent ${place}/agent.sock`,
    'identityfile none',
    `knownhostscommand /bin/echo lab ${key}`,
    'userknownhostsfile none',
    'globalknownhostsfile none',
    'stricthostkeychecking true',
    'passwordauthentication no',
    'kbdinteractiveauthentication no',
    'forwardagent no',
];

// invariant: the words `login` gives in a machine are run by the system's own ssh: what it says of them with `-G`, by
// what is missing, then a command, which asks the machine's own program for a session to the other and ends with it.
export function enteredByTheRealSsh(
    folders: Folders,
): Dialed & { readonly unread: readonly string[] } {
    const place = join(folders.folder('spwn-door'), 'a "$(id) b');
    mkdirSync(place);
    const program = join(place, 'spwn');
    writeFileSync(
        program,
        String.raw`#!/bin/sh
printf '%s\n' "$*" >> "$(dirname "$0")/dialed"
exit 1
`,
    );
    chmodSync(program, 0o755);
    // value: the agent's path holds no dollar, which ssh would read as a variable.
    const beside = join(place, '..');
    const at = { agent: join(beside, 'agent.sock'), program };
    const reached = { address: '192.0.2.1', config: '', hostKey: key, machine: 'lab' };
    const [ssh = '', ...words] = login(reached, ['true'], false, at);
    const ran = (...argv: readonly string[]) =>
        Bun.spawnSync([ssh, ...argv], {
            env: { HOME: beside, PATH: '/usr/bin:/bin' },
            stderr: 'pipe',
            stdin: 'ignore',
            stdout: 'pipe',
        });
    const read = ran('-G', ...words)
        .stdout.toString()
        .split('\n');
    const { exitCode } = ran(...words);
    const dialed = join(place, 'dialed');
    return {
        dialed: existsSync(dialed) ? readFileSync(dialed, 'utf8').split('\n').filter(Boolean) : [],
        exits: [exitCode ?? -1],
        unread: held(beside).filter((line) => !read.includes(line)),
    };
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
