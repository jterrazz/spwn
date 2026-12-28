import {
    chmodSync,
    mkdirSync,
    readdirSync,
    readFileSync,
    renameSync,
    statSync,
    symlinkSync,
    writeFileSync,
} from 'node:fs';
import { join } from 'node:path';

import { background } from '../../../../../kernel/confirmation/context.ts';
import { inProcess } from '../../../../../kernel/record/process.ts';
import { Technology } from '../../../../hypervisor/__tests__/environment/technology.adapter.ts';
import { cleaned, fresh } from '../../../__tests__/machine/copying.ts';
import { code, owned, pinned } from '../../../__tests__/machine/owned.ts';
import { inGuest, login } from '../../../composition.ts';
import { badCommand, badName } from '../../../contract/modes.ts';
import type { Order } from '../../../internal/domain/machine.ts';
import type { Host } from '../../../internal/infrastructure/own/host.ts';
import { written } from '../../../internal/infrastructure/own/record.ts';

const context = background();

// value: the owner's own ssh configuration of the proofs, which declares `build` with settings of his.
const hisBuild = 'Host build\n  HostName 10.0.0.9\n  ForwardAgent yes\n';

const order = (id: string, name: string): Order => ({
    ephemeral: false,
    id,
    image: 'base',
    mounts: [],
    name,
    network: 'nat',
    size: { cpus: 0, disk: 0, memory: 0 },
});

// value: every name under a folder, by its path below it, with its permission bits.
function tree(folder: string, below = ''): readonly string[] {
    return readdirSync(join(folder, below))
        .toSorted()
        .flatMap((name) => {
            const path = below === '' ? name : `${below}/${name}`;
            const stat = statSync(join(folder, path));
            const line = `${path} ${(stat.mode % 0o1000).toString(8)}`;
            return stat.isDirectory() ? [line, ...tree(folder, path)] : [line];
        });
}

// value: the engine's own machines `build` and `other`, named `Build` and `Other Box`, both pinned, keeping Spwn's own
// ssh files in a folder of the program's state, and a home of the owner whose own file declares `build`; where each
// lies.
async function spelling(): Promise<readonly [Host, string, string]> {
    const [state, at] = await fresh();
    const [home, his] = await fresh();
    mkdirSync(join(his, '.ssh'), { mode: 0o700 });
    writeFileSync(join(his, '.ssh/config'), hisBuild, { mode: 0o600 });
    const host = owned(new Technology({ disk: 20, name: 'base' }), inProcess());
    host.home = async () => await Promise.resolve({ account: '', files: home, path: his });
    host.ssh = {
        hosts: '',
        lead: (text, body) => `${body}\n${text}`,
        path: '/state',
        program: '/app/spwn',
        state: async () => await Promise.resolve(state),
        unlead: (text, body) => (text.startsWith(`${body}\n`) ? text.slice(body.length + 1) : text),
    };
    for (const [id, name] of [
        ['build', 'Build'],
        ['other', 'Other Box'],
    ] as const) {
        await host.create(context, order(id, name));
        await host.book.amend(context, id, (kept) =>
            written({
                ...(kept ?? { id, image: '', made: '', name, system: '' }),
                host_key: pinned,
            }),
        );
    }
    return [host, at, his];
}

afterAll(cleaned);

describe('spell', () => {
    test('testMachinesSSHDialsPinnedAMachineTheOwnersFileDeclares', async () => {
        // Given - two machines pinned, one of which the owner's own file declares
        const [host, at, his] = await spelling();

        // When - Spwn's own files are written, and its block led in his file
        await host.spell(context);
        await host.led(context);
        const config = readFileSync(join(at, 'ssh/config'), 'utf8');
        const included = readFileSync(join(at, 'ssh/included'), 'utf8');

        // Then - both are pinned by their ids alone, Spwn's file ends closed, his Include ends bare and leads it
        expect([
            host.ssh?.path === undefined ? '' : `${host.ssh.path}/ssh/config`,
            [config.includes('Other Box'), config.includes('Build')],
            [
                'Host build\n',
                'Host other\n',
                'UserKnownHostsFile "/state/ssh/known_hosts"',
                'StrictHostKeyChecking yes',
                'Host *\n  ProxyCommand /usr/bin/false\n',
            ].map((line) => config.includes(line)),
            [
                included.includes('Host build\n'),
                included.includes('Host other\n'),
                included.endsWith('\nHost *\n'),
            ],
            readFileSync(join(at, 'ssh/known_hosts'), 'utf8'),
            readFileSync(join(his, '.ssh/config'), 'utf8'),
        ]).toStrictEqual([
            '/state/ssh/config',
            [false, false],
            [true, true, true, true, true],
            [false, true, true],
            `build ${pinned}\nother ${pinned}\n`,
            `Include "/state/ssh/included"\n${hisBuild}`,
        ]);
    });

    test('a file of his that is not UTF-8 keeps every one of its bytes when the block is led in it', async () => {
        // Given - his own file, saved in another encoding, with a mark a text reader drops
        const [host, , his] = await spelling();
        const file = join(his, '.ssh/config');
        const bytes = Buffer.concat([
            Buffer.from([0xef, 0xbb, 0xbf, 0x23, 0x20]),
            Buffer.from(Uint8Array.from({ length: 128 }, (_, at) => at + 128)),
            Buffer.from(`\n${hisBuild}`),
        ]);
        writeFileSync(file, bytes);

        // When - the block is led in his file
        await host.spell(context);
        await host.led(context);

        // Then - the block leads it, and every byte of his follows
        const led = Buffer.from('Include "/state/ssh/included"\n');
        expect(readFileSync(file).equals(Buffer.concat([led, bytes]))).toBe(true);
    });

    test('an ssh file or folder already loose is closed to everyone but the owner at every spell', async () => {
        // Given - Spwn's ssh folder at 0777, its known hosts already written at 0666, its configuration at 0644
        const [host, at] = await spelling();
        await host.spell(context);
        chmodSync(join(at, 'ssh'), 0o777);
        chmodSync(join(at, 'ssh/known_hosts'), 0o666);
        chmodSync(join(at, 'ssh/config'), 0o644);

        // When - the files are written again, with nothing in them to change
        await host.spell(context);

        // Then - the folder is 0700 again and every file 0600
        expect(tree(at)).toStrictEqual([
            'ssh 700',
            'ssh/config 600',
            'ssh/device.pub 600',
            'ssh/included 600',
            'ssh/known_hosts 600',
        ]);
    });

    test('an ssh file that is a link is refused, and the file it names is left as it was', async () => {
        // Given - Spwn's configuration swapped for a link to a file of the owner's at 0644
        const [host, at, his] = await spelling();
        await host.spell(context);
        writeFileSync(join(his, 'mine'), 'his own\n', { mode: 0o644 });
        chmodSync(join(his, 'mine'), 0o644);
        const config = join(at, 'ssh/config');
        symlinkSync(join(his, 'mine'), `${config}.link`);
        renameSync(`${config}.link`, config);

        // When - the files are written again
        const said = await code(host.spell(context));

        // Then - refused as a link; his file keeps its bytes and its mode
        expect([
            said,
            readFileSync(join(his, 'mine'), 'utf8'),
            (statSync(join(his, 'mine')).mode % 0o1000).toString(8),
        ]).toStrictEqual(['system.link', 'his own\n', '644']);
    });

    test("a login runs /usr/bin/ssh alone, on Spwn's own configuration, with -- before every word it is handed", () => {
        // Given - a machine reached, and a command whose words a shell would read as more
        const reached = { address: '192.168.64.9', config: '/state/ssh/config', machine: 'build' };
        const words = ['sh', '-c', 'exit 7', 'a b', '$(id)', "it's", ''];

        // When - a session and a command are asked, then a machine named as a flag and a word holding a NUL
        const refused = [
            () => login({ ...reached, machine: '-oProxyCommand=touch /tmp/x' }, undefined),
            () => login(reached, ['true', 'a\0b']),
        ].map((asked) => {
            try {
                asked();
                return '';
            } catch (error) {
                return error instanceof Error
                    ? error.message.slice(0, error.message.indexOf(':'))
                    : '';
            }
        });

        // Then - /usr/bin/ssh -F, -t or -T, then -- before the machine and its line, which ends with the quoted words; flag and NUL refused
        expect([login(reached, undefined), login(reached, words), refused]).toStrictEqual([
            ['/usr/bin/ssh', '-F', '/state/ssh/config', '-t', '--', 'build'],
            [
                '/usr/bin/ssh',
                '-F',
                '/state/ssh/config',
                '-T',
                '--',
                'build',
                expect.stringMatching(
                    /^'\/bin\/sh' '-c' 'case .*' 'sh' '-c' 'exit 7' 'a b' '\$\(id\)' 'it'\\''s' ''$/u,
                ),
            ],
            [badName.code, badCommand.code],
        ]);
    });

    test('a command a person answers is asked at a terminal, and run by the shell that says its exits apart from those of ssh', () => {
        // Given - a machine reached, and a program that asks its person
        const reached = { address: '192.168.64.9', config: '/state/ssh/config', machine: 'build' };
        const words = ['gh', 'auth', 'login'];

        // Then - a terminal is asked, and the line is the seated one, never the one of a command with no terminal
        const line = login(reached, words, true);
        const seated = inGuest(words, 'seated').map(
            (word) => `'${word.replaceAll("'", String.raw`'\''`)}'`,
        );
        expect(line).toStrictEqual(login(reached, words).with(3, '-t').with(6, seated.join(' ')));
        expect(line.at(-1)).not.toBe(login(reached, words).at(-1));
    });
});
