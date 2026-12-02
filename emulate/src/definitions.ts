import { defineSystem } from './define.ts';
import type { Disk } from './program.ts';

const user = 'admin';

// value: the disk the root of a fresh machine is on, of either system, so that a case of `df` reads one line.

const root: Disk = { size: 31_025_332_224, used: 4_978_831_360 };

const now = '2026-11-30T14:02:00Z';

// value: Ubuntu with Tailscale from its own archive, signed in to no tailnet; its user runs as root by `sudo -n`; it
// knows root; it holds git, which its archive holds newer, and Tailscale; ssh and tailscaled run; Linux on two
// processors, 4 GB of memory of which 3 are free; it wrote 2 GiB and received 700 MiB.

export const ubuntuSystem = defineSystem({
    ground: {
        hardware: {
            data: { size: 0, used: 0 },
            kernel: 'Linux',
            load: [0.52, 0.58, 0.59],
            memory: { available: 3_221_225_472, total: 4_118_327_296 },
            processors: 2,
            received: 734_003_200,
            root,
            written: 2_147_483_648,
        },
        home: `/home/${user}`,
        modes: { '/etc/passwd': 0o644 },
        moment: now,
        owners: { '/etc/passwd': 'root' },
        packages: { git: '1:2.43.0-1ubuntu7.3', tailscale: '1.104.7' },
        services: {
            ssh: { activity: 'active', startup: 'disabled' },
            tailscaled: { activity: 'active', startup: 'enabled' },
        },
        upgradable: ['git'],
        users: [{ home: '/root', name: 'root', shell: '/bin/bash', uid: 0 }],
        workdir: `/home/${user}`,
    },
    name: 'ubuntu-24.04',
    programs: [
        'apt-get',
        'cat',
        'curl',
        'date',
        'df',
        'dpkg-query',
        'du',
        'getent',
        'gh',
        'git',
        'mkdir',
        'nc',
        'npm',
        'nproc',
        'printenv',
        'rm',
        'ss',
        'stat',
        'systemctl',
        'tailscale',
        'true',
        'uname',
    ],
    sudo: true,
});

// value: macOS, which logs its user (501) in at its start, with Homebrew and Tailscale serving nothing; a Mac's kernel
// on eight processors, 16 GB of memory of which 2 are free, its data on a volume of 12 GiB used; it wrote 8 GiB and
// received 1 GiB; no battery, and no job of its user's.

export const macosSystem = defineSystem({
    ground: {
        hardware: {
            data: { size: root.size, used: 12_884_901_888 },
            kernel: 'Darwin',
            load: [1.62, 1.83, 1.98],
            memory: { available: 2_147_483_648, total: 17_179_869_184 },
            processors: 8,
            received: 1_073_741_824,
            root,
            written: 8_589_934_592,
        },
        home: `/Users/${user}`,
        loginUser: user,
        moment: now,
        uid: 501,
        workdir: `/Users/${user}`,
    },
    name: 'macos',
    programs: [
        'brew',
        'caffeinate',
        'curl',
        'date',
        'defaults',
        'df',
        'du',
        'gh',
        'git',
        'id',
        'ioreg',
        'launchctl',
        'lsof',
        'mkdir',
        'netstat',
        'npm',
        'pmset',
        'printenv',
        'rm',
        'sysctl',
        'tailscale',
        'tart',
        'true',
        'uname',
    ],
    sudo: false,
});
