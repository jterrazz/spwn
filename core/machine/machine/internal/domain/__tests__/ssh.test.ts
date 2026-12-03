import { config, declared, include, knownHosts, undeclared } from '../ssh.ts';

const key = 'ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIKdHCmQ1nX6E1rIw7Bp4Ag8Fz2uJ3c5Wl3P5vXy5S8bN';

const places = {
    agent: '/state/agent.sock',
    device: '/state/ssh/device.pub',
    known: '/state/ssh/known_hosts',
    program: '/Applications/Spwn "Next".app/spwn$`x`',
};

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
});
