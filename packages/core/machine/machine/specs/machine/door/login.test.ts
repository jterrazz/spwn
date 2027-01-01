import { throughDoor } from '../../../internal/domain/ssh.ts';

const key = 'ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIKdHCmQ1nX6E1rIw7Bp4Ag8Fz2uJ3c5Wl3P5vXy5S8bN';

describe('login', () => {
    // value: the real ssh reads these words in the cell and contract tiers (`login.spec.ts`).
    test('a machine reaches another by options alone: its own program, the agent of its door, and the pin it was told', () => {
        // Given - the door of a machine, in a folder whose name a shell would read as more
        const at = { agent: '/a b/agent.sock', program: '/opt/s"$(id)/spwn' };

        // When - the words of its ssh are made
        const words = throughDoor({ hostKey: key, name: 'lab' }, at);

        // Then - no file, no key of a file, no password and nothing forwarded
        expect(words.slice(0, 2)).toStrictEqual(['-F', 'none']);
        const held = [
            'User=admin',
            'HostKeyAlias=lab',
            String.raw`ProxyCommand="/opt/s\"\$(id)/spwn" internal pipe lab`,
            'IdentityAgent="/a b/agent.sock"',
            'IdentityFile=none',
            `KnownHostsCommand=/bin/echo lab ${key}`,
            'UserKnownHostsFile=none',
            'GlobalKnownHostsFile=none',
            'StrictHostKeyChecking=yes',
            'PasswordAuthentication=no',
            'KbdInteractiveAuthentication=no',
            'ForwardAgent=no',
        ];
        expect(held.filter((option) => !words.includes(option))).toStrictEqual([]);
    });

    test.each([
        ['lab', `${key}\nevil ${key}`],
        ['lab', ''],
        ['-oProxyCommand=x', key],
    ])('a machine reaches nothing by the name %j and the pin %j', (name, hostKey) => {
        // Given - what a Mac would never tell
        const at = { agent: '/agent.sock', program: '/spwn' };

        // Then - no word is made
        expect(() => throughDoor({ hostKey, name }, at)).toThrow('no key of ssh');
    });
});
