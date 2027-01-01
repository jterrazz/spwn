import { spawnSync } from 'node:child_process';

import { throughDoor } from '../../../internal/domain/ssh.ts';

const key = 'ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIKdHCmQ1nX6E1rIw7Bp4Ag8Fz2uJ3c5Wl3P5vXy5S8bN';

describe('login', () => {
    test('a machine reaches another by options alone: its own program, the agent of its door, and the pin it was told', () => {
        // Given - the door of a machine, in a folder whose name a shell would read as more
        const at = {
            agent: '/a b/agent.sock',
            call: 'machines.exec',
            program: '/opt/s"$(id)/spwn',
        };

        // When - the system's ssh says how it reads the words
        const words = throughDoor({ hostKey: key, name: 'lab' }, at);
        const ssh = spawnSync('/usr/bin/ssh', [...words, '-G', '--', 'lab'], { encoding: 'utf8' });
        const read = ssh.stdout.split('\n');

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
