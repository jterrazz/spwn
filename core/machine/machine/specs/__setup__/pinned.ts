import { chmodSync, existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { background } from '../../../../kernel/confirmation/context.ts';
import { login } from '../../composition.ts';
import { knownHosts, own } from '../../internal/domain/ssh.ts';
import { fingerprint, Keyed } from '../../internal/infrastructure/own/lockdown.ts';
import type { Folders } from './login.ts';

// value: what the real programs did with what the own host hands them: the options the real ssh reads in Spwn's own
// configuration for a machine pinned; how a login ended against a real sshd whose host key is the one pinned, another
// one, or none; whether the print of the pin is the one `ssh-keygen` writes; and what the real shell wrote of the
// device key's step, for the key and for a word a shell would read as more.
export type Pinned = {
    readonly dials: readonly string[];
    readonly keyed: {
        readonly hostile: boolean;
        readonly line: boolean;
        readonly mode: string;
        readonly touched: readonly string[];
    };
    readonly options: Readonly<Record<string, string>>;
    readonly print: boolean;
    readonly stranger: Readonly<Record<string, string>>;
};

const env = (home: string): Record<string, string> => ({ HOME: home, PATH: '/usr/bin:/bin' });

export function ran(words: readonly string[], home: string): readonly [exit: number, said: string] {
    const done = Bun.spawnSync([...words], {
        env: env(home),
        stderr: 'pipe',
        stdin: 'ignore',
        stdout: 'pipe',
    });
    return [done.exitCode, `${done.stdout.toString()}${done.stderr.toString()}`];
}

// value: a key made by the real `ssh-keygen` in the chain's folder, its public line's type and key alone.
export function made(place: string, name: string, kind: readonly string[]): string {
    const [exit, said] = ran(
        ['/usr/bin/ssh-keygen', '-q', ...kind, '-N', '', '-C', '', '-f', join(place, name)],
        place,
    );
    if (exit !== 0) {
        throw new Error(`ssh-keygen made no key: ${said}`);
    }
    return readFileSync(join(place, `${name}.pub`), 'utf8')
        .trim()
        .split(/\s+/u)
        .slice(0, 2)
        .join(' ');
}

const wanted: ReadonlySet<string> = new Set([
    'checkhostip',
    'forwardagent',
    'globalknownhostsfile',
    'hostkeyalgorithms',
    'hostkeyalias',
    'identitiesonly',
    'identityagent',
    'identityfile',
    'kbdinteractiveauthentication',
    'passwordauthentication',
    'proxycommand',
    'stricthostkeychecking',
    'updatehostkeys',
    'user',
    'userknownhostsfile',
]);

// value: what the closed tail sets, read for a name with no block; the user and the host key algorithms of such a name
// are ssh's own defaults, which differ from one system to the next.
const tail: ReadonlySet<string> = new Set([
    'globalknownhostsfile',
    'identitiesonly',
    'identityagent',
    'kbdinteractiveauthentication',
    'passwordauthentication',
    'proxycommand',
    'stricthostkeychecking',
    'userknownhostsfile',
]);

// value: the options the real ssh reads for the login's machine, run as the login's own words with `-G` after the
// program, so it prints what it would dial under and dials nothing; the chain's folder is written `<chain>`, and an
// option ssh prints more than once is its values joined.
function options(
    words: readonly string[],
    home: string,
    keys: ReadonlySet<string>,
): Readonly<Record<string, string>> {
    const [, said] = ran([words[0] ?? '', '-G', ...words.slice(1)], home);
    const read: Record<string, string> = {};
    for (const line of said.split('\n')) {
        const [key = '', ...value] = line.split(' ');
        if (keys.has(key)) {
            const now = value.join(' ').replaceAll(home, '<chain>');
            read[key] = read[key] === undefined ? now : `${read[key]}, ${now}`;
        }
    }
    return read;
}

// value: how the real ssh ended a login whose way to the machine is a real sshd run as the chain's user in inetd mode,
// holding the host key handed: let in to its login, which no key of the chain's passes, or its host key refused.
function dial(words: readonly string[], home: string): string {
    const [exit, said] = ran(words, home);
    if (said.includes('Host key verification failed')) {
        return `${String(exit)} host key refused`;
    }
    if (said.includes('Permission denied')) {
        return `${String(exit)} host key taken, login refused`;
    }
    return `${String(exit)} ${said}`;
}

// value: what the real shell writes when it runs the device key's step for the user `admin` with that home moved to
// the chain's folder, the key's line handed as the step hands it.
async function keyedBy(place: string, line: string): Promise<Pinned['keyed']> {
    const home = join(place, 'admin');
    mkdirSync(home);
    const steps = await new Keyed({ own: async () => await Promise.resolve(line) }).install(
        background(),
        'linux',
    );
    const theirs = (steps[0]?.command.args?.at(-1) ?? '').replace(/\/\.ssh$/u, '');
    const written = (word: string): string => word.replaceAll(theirs, home);
    const shell = steps.find((step) => step.command.program === '/bin/sh')?.command.args ?? [];
    for (const step of steps.filter((one) => one.command.program !== '/bin/chown')) {
        ran([step.command.program, ...(step.command.args ?? []).map(written)], place);
    }
    const file = join(home, '.ssh/authorized_keys');
    const keyLine = readFileSync(file, 'utf8');
    const mode = (statSync(file).mode % 0o1000).toString(8);
    const hostile = `x'; touch ${place}/one; '$(touch ${place}/two)\`touch ${place}/three\``;
    ran(['/bin/sh', shell[0] ?? '', written(shell[1] ?? ''), shell[2] ?? '', hostile], place);
    return {
        hostile: readFileSync(file, 'utf8') === `${hostile}\n`,
        line: keyLine === `${line}\n`,
        mode,
        touched: ['one', 'two', 'three'].filter((name) => existsSync(join(place, name))),
    };
}

// invariant: what the own host hands the real programs is read by them as it means: Spwn's own configuration, under a
// state folder whose name holds a `%`, holds a machine to the pin alone, strictly, and dials a name with no block
// nowhere; a login under it is let in only by the host key pinned and refused by another or
// by none, so no host key is taken on its first use; the print of the pin is the one ssh writes; and the device key's
// step writes the key's line as one word, a word a shell would read as more written whole and nothing run.
export async function pinnedByTheRealPrograms(folders: Folders): Promise<Pinned> {
    const place = join(folders.folder('spwn-pinned'), 'state50%');
    mkdirSync(place);
    const host = made(place, 'host', ['-t', 'ed25519']);
    const other = made(place, 'other', ['-t', 'ed25519']);
    const device = made(place, 'device', ['-t', 'ecdsa', '-b', '256']);
    const program = join(place, 'spwn');
    writeFileSync(
        program,
        `#!/bin/sh\nexec /usr/sbin/sshd -i -f /dev/null -h '${join(place, 'host')}' -o PidFile=none -o UsePAM=no 2>/dev/null\n`,
    );
    chmodSync(program, 0o755);
    const places = {
        agent: join(place, 'agent.sock'),
        device: join(place, 'device.pub'),
        hosts: '',
        known: join(place, 'known_hosts'),
        program,
    };
    const file = join(place, 'config');
    writeFileSync(file, own([{ hostKey: host, name: 'build' }], places));
    const words = login({ address: '192.0.2.1', config: file, machine: 'build' }, ['true']);
    const dials = [host, other, ''].map((pin) => {
        writeFileSync(
            places.known,
            pin === '' ? '' : knownHosts([{ hostKey: pin, name: 'build' }]),
        );
        return dial(words, place);
    });
    const [, print] = ran(['/usr/bin/ssh-keygen', '-lf', join(place, 'host.pub')], place);
    const stranger = login({ address: '', config: file, machine: 'nobody' }, ['true']);
    const [unknown] = ran(stranger, place);
    return {
        dials: [...dials, `${String(unknown)} for a name with no block`],
        keyed: await keyedBy(place, device),
        options: options(
            login({ address: '', config: file, machine: 'build' }, undefined),
            place,
            wanted,
        ),
        print: print.split(' ')[1] === fingerprint(host),
        stranger: options(stranger, place, tail),
    };
}
