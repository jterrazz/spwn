import { apt } from '../../../internal/domain/providers/apt.ts';

// value: what apt 2.8 prints of `-V --print-uris install`, with every heading of its own that lists packages.
const said = `Reading package lists...
Building dependency tree...
The following additional packages will be installed:
   libonig5 (6.9.9-1build1)
Suggested packages:
   git-doc (1:2.43.0-1ubuntu7.3)
The following NEW packages will be installed:
   jq (1.7.1-3ubuntu0.24.04.1)
The following packages have been kept back:
   curl (8.5.0-2ubuntu10.6 => 8.5.0-2ubuntu10.7)
The following packages will be upgraded:
   libssl3t64 (3.0.13-0ubuntu3.4 => 3.0.13-0ubuntu3.6)
   zlib1g:i386 (1:1.3.dfsg-3.1ubuntu2 => 1:1.3.dfsg-3.1ubuntu2.1)
The following packages will be DOWNGRADED:
   git (1:2.43.0-1ubuntu7.3 => 1:2.43.0-1ubuntu7)
2 upgraded, 1 newly installed, 1 downgraded, 0 to remove and 1 not upgraded.
'http://ports.ubuntu.com/jq_1.7.1_arm64.deb' jq_1.7.1_arm64.deb 65888 MD5Sum:0
`;

const removing = `The following packages will be REMOVED:
   mawk (1.3.4.20240123-1build1)
   old-tool:i386* (1.0)
The following NEW packages will be installed:
   original-awk (1:20230909-1)
`;

describe('dry', () => {
    test('apt is asked what an install would replace without ordering its steps, and never with a yes', () => {
        // Given - the question of an install of two packages
        const asked = apt.dry?.asks(
            [
                { name: 'jq', version: '1.7' },
                { name: 'git', version: '2' },
            ],
            { options: [], update: false },
        );

        // Then - it is the one that lists what apt would fetch
        expect(asked).toStrictEqual([
            '/usr/bin/apt-get',
            '-V',
            '--print-uris',
            'install',
            '--no-remove',
            'jq=1.7',
            'git=2',
        ]);
    });

    test('what apt upgrades and what it takes back a version are replaced, and nothing it brings or keeps back is', () => {
        // Given - the words of a real apt
        const moved = apt.dry?.moves(said);

        // Then - each copy with both of its versions, without its architecture
        expect(moved).toStrictEqual([
            { from: '3.0.13-0ubuntu3.4', name: 'libssl3t64', to: '3.0.13-0ubuntu3.6' },
            { from: '1:1.3.dfsg-3.1ubuntu2', name: 'zlib1g', to: '1:1.3.dfsg-3.1ubuntu2.1' },
            { from: '1:2.43.0-1ubuntu7.3', name: 'git', to: '1:2.43.0-1ubuntu7' },
        ]);
        expect(apt.dry?.removes?.(said)).toStrictEqual([]);
    });

    test('an install that would remove a package says each one, and is no answer of what it replaces', () => {
        // Given - an apt that would remove two packages
        const removed = apt.dry?.removes?.(removing);

        // Then - each by its name alone
        expect([removed, apt.dry?.moves(removing)]).toStrictEqual([
            ['mawk', 'old-tool'],
            undefined,
        ]);
    });
});
