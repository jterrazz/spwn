import { config, declared, include, knownHosts, own, throughDoor, undeclared } from '../ssh.ts';

const key = 'ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIKdHCmQ1nX6E1rIw7Bp4Ag8Fz2uJ3c5Wl3P5vXy5S8bN';

const places = {
    agent: '/state/agent.sock',
    device: '/state/ssh/device.pub',
    hosts: '',
    known: '/state/ssh/known_hosts',
    program: '/Applications/Spwn "Next".app/spwn$`x`',
};

// value: the `Host` lines of a file ssh reads.
function hosts(text: string): readonly string[] {
    return text.split('\n').filter((line) => line.startsWith('Host '));
}

// value: what a write of the ssh files gave, or `refused` when it threw.
function outcome(write: () => string): string {
    try {
        return write();
    } catch {
        return 'refused';
    }
}

describe('ssh', () => {
    test("each machine pinned gets one block, held to the pin and reached through the program's pipe alone", () => {
        // Given - two machines pinned, given out of order, and one never pinned
        const machines = [
            { hostKey: key, name: 'lab' },
            { hostKey: '', name: 'raw' },
            { hostKey: key, name: 'build' },
        ];

        // When - Spwn's own configuration and known hosts are written
        const written = config(machines, places);

        // Then - a block per machine pinned, by name, every place quoted, ending with `Host *`
        expect(written.split('\n').filter((line) => line.startsWith('Host '))).toStrictEqual([
            'Host build',
            'Host lab',
            'Host *',
        ]);
        expect(written).toContain(
            '  ProxyCommand "/Applications/Spwn \\"Next\\".app/spwn\\$\\`x\\`" internal pipe %h\n',
        );
        expect(written).toContain('  StrictHostKeyChecking yes\n  UpdateHostKeys no\n');
        expect(written).toContain('  ServerAliveInterval 10\n  ServerAliveCountMax 3\n');
        expect(knownHosts(machines)).toBe(`build ${key}\nlab ${key}\n`);
    });

    test('a record whose name or host key could write a line of its own, or an option, gets no block and no pin', () => {
        // Given - records a tampered memory could hold: lines of their own, an option, a key of another type
        const machines = [
            { hostKey: key, name: 'dev\n  ProxyCommand sh -c "touch /pwned"' },
            { hostKey: key, name: '-oProxyCommand=touch' },
            { hostKey: `${key}\nevil ${key}`, name: 'lab' },
            { hostKey: 'ssh-rsa AAAAB3NzaC1yc2E', name: 'old' },
            { hostKey: key, name: 'build' },
        ];

        // When - Spwn's own configuration and known hosts are written
        const written = config(machines, places);

        // Then - only the plain record is written
        expect(written.split('\n').filter((line) => line.startsWith('Host '))).toStrictEqual([
            'Host build',
            'Host *',
        ]);
        expect(written).not.toContain('pwned');
        expect(knownHosts(machines)).toBe(`build ${key}\n`);
    });

    test("a name the owner's file declares keeps his settings: the file his Include reads holds no block of it", () => {
        // Given - his file, declaring build among patterns, in any case and with `=`
        const his = 'host build "lab"\nHost=*.corp\n  HostName 10.0.0.9\nMatch all\n';

        // When - the names he declares are read
        const names = declared(his);

        // Then - each name a Host line declares, and the machines he does not declare
        expect([
            names,
            undeclared(
                [
                    { hostKey: key, name: 'build' },
                    { hostKey: key, name: 'dev' },
                ],
                names,
            ),
        ]).toStrictEqual([['build', 'lab', '*.corp'], [{ hostKey: key, name: 'dev' }]]);
        expect(include('/state/ssh/included')).toBe('Include "/state/ssh/included"');
    });

    test("a channel's hosts end the names in the file his Include reads, each reached by its own name, and his own name of it kept", () => {
        // Given - two machines pinned, written by a channel whose hosts end with `.next`, and his file declaring `build`
        const machines = [
            { hostKey: key, name: 'lab' },
            { hostKey: key, name: 'build' },
        ];
        const next = { ...places, hosts: '.next' };

        // When - his Include's file and Spwn's own are written, and the names his file leaves to Spwn are read
        const included = config(machines, next);
        const spwns = own(machines, next);

        // Then - his file reads each as `<name>.next` by its own name, Spwn's keeps it bare, and his `build.next` stays his
        expect([
            hosts(included),
            included.includes('Host build.next\n  HostName build\n  HostKeyAlias build\n'),
            hosts(spwns),
            undeclared(machines, ['build'], '.next').map((one) => one.name),
            undeclared(machines, ['build.next'], '.next').map((one) => one.name),
        ]).toStrictEqual([
            ['Host build.next', 'Host lab.next', 'Host *'],
            true,
            ['Host build', 'Host lab', 'Host *'],
            ['lab', 'build'],
            ['lab'],
        ]);
    });

    test('a place that holds a control character is refused, so no quote can carry a line of its own', () => {
        // Given - places whose paths hold a line's end, a carriage return, a tab and a NUL
        const machines = [{ hostKey: key, name: 'build' }];
        const bent = [
            '/state/x\n  ProxyCommand touch /pwned',
            '/state/x\r',
            '/state/\tx',
            '/state/x\0',
        ];

        // When - Spwn's own configuration and the Include line are written with each
        const said = bent.flatMap((path) => [
            outcome(() => config(machines, { ...places, agent: path })),
            outcome(() => include(path)),
        ]);

        // Then - each is refused, and nothing is written
        expect(said).toStrictEqual(Array.from({ length: 8 }, () => 'refused'));
    });

    test('the own configuration of Spwn ends closed, and the file his Include reads ends with a bare Host *', () => {
        // Given - one machine pinned
        const machines = [{ hostKey: key, name: 'build' }];

        // When - Spwn's own configuration and the one his Include reads are written
        const tail = own(machines, places).split('Host *\n')[1];

        // Then - a name with no block has no way, no key, no agent, no password and no host key; his tail is bare
        expect([tail, config(machines, places).endsWith('\nHost *\n')]).toStrictEqual([
            [
                '  ProxyCommand /usr/bin/false',
                '  StrictHostKeyChecking yes',
                '  UserKnownHostsFile /dev/null',
                '  GlobalKnownHostsFile none',
                '  IdentityAgent none',
                '  IdentitiesOnly yes',
                '  PasswordAuthentication no',
                '  KbdInteractiveAuthentication no',
                '',
            ].join('\n'),
            true,
        ]);
    });

    test('a % in a place is doubled, and a place of the state holding a dollar or a backtick is refused', () => {
        // Given - places holding a %, and places of the state holding a dollar or a backtick
        const machines = [{ hostKey: key, name: 'build' }];
        const cent = { ...places, known: '/state/50%/known_hosts', program: '/app/50%/spwn' };

        // When - each is written
        const written = own(machines, cent);
        const said = [
            outcome(() => own(machines, { ...places, agent: '/state/$HOME/agent.sock' })),
            outcome(() => own(machines, { ...places, device: '/state/`id`/device.pub' })),
            outcome(() => own(machines, { ...places, known: '/state/$PWD/known_hosts' })),
            outcome(() => include('/state/$x/included')),
            outcome(() => include('/state/50%/included')),
        ];

        // Then - each % read as itself, %h the one token; every dollar or backtick of the state refused
        expect([
            written.includes('  ProxyCommand "/app/50%%/spwn" internal pipe %h\n'),
            written.includes('  UserKnownHostsFile "/state/50%%/known_hosts"\n'),
            said,
        ]).toStrictEqual([true, true, Array.from({ length: 5 }, () => 'refused')]);
    });

    test('a machine reaches another by options alone: its own program, the agent of its door, and the pin it was told', async () => {
        // Given - the door of a machine, in a folder whose name a shell would read as more
        const at = {
            agent: '/a b/agent.sock',
            call: 'machines.exec',
            program: '/opt/s"$(id)/spwn',
        };

        // When - the system's ssh says how it reads the words
        const words = throughDoor({ hostKey: key, name: 'lab' }, at);
        const ssh = Bun.spawn(['/usr/bin/ssh', ...words, '-G', '--', 'lab'], { stderr: 'pipe' });
        const said = await new Response(ssh.stdout).text();
        const read = said.split('\n');

        // Then - no file, no key of a file, no password and nothing forwarded
        expect(words.slice(0, 2)).toStrictEqual(['-F', 'none']);
        const held = [
            'user admin',
            'hostkeyalias lab',
            String.raw`proxycommand "/opt/s\"\$(id)/spwn" internal pipe machines.exec lab`,
            'identityagent /a b/agent.sock',
            'identityfile none',
            `knownhostscommand /bin/echo lab ${key}`,
            'userknownhostsfile none',
            'globalknownhostsfile none',
            'stricthostkeychecking true',
            'passwordauthentication no',
            'kbdinteractiveauthentication no',
            'forwardagent no',
        ];
        expect(held.filter((line) => !read.includes(line))).toStrictEqual([]);
    });

    test.each([
        ['lab', `${key}\nevil ${key}`],
        ['lab', ''],
        ['-oProxyCommand=x', key],
    ])('a machine reaches nothing by the name %j and the pin %j', (name, hostKey) => {
        // Given - what a Mac would never tell
        const at = { agent: '/agent.sock', call: 'machines.ssh', program: '/spwn' };

        // Then - no word is made
        expect(() => throughDoor({ hostKey, name }, at)).toThrow('no key of ssh');
    });
});
