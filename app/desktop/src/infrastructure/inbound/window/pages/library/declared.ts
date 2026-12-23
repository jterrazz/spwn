import { program } from '@spwn/core/extension/display';

import type { Fleet } from '../../../../../application/fleet/gateway.ts';
import type { LibraryEntry } from '../../../../../application/fleet/model.ts';
import { servedOf } from '../../../../../application/fleet/read.ts';

// value: one setting a Machinefile declares, the check that proves it, and where the owner fixes it when Spwn cannot.
export type Declared = {
    readonly area: string;
    readonly check: string;
    readonly id: string;
    readonly name: string;
    readonly want: string;
    readonly where?: string;
};

// value: a Machinefile for the devices that run machines, and one for the machines themselves.
export type Kind = 'device' | 'machine';

export const systemName = (system: string): string => (system === 'macos' ? 'macOS' : 'Linux');

// value: the system image a new machine starts from, by its system (demo v9, p-library.js planOf).
export const imageOf = (system: string): string =>
    system === 'macos' ? 'macos-tahoe-base' : 'ubuntu-24.04';

export const LIFE: Readonly<Record<string, string>> = {
    'always on': 'Always on',
    kept: 'Kept',
    temporary: 'Temporary · deleted after use',
};

// value: the settings `@spwn/base` declares for every machine of a system, then for a device (demo v9, data.js
// value: declaredMF): Spwn checks them all, and the owner fixes a setting with a place himself.
const BASE: Readonly<Record<string, readonly Declared[]>> = {
    linux: [
        {
            area: 'Security',
            check: 'cryptsetup status',
            id: 'encryption',
            name: 'Disk encryption',
            want: 'On',
        },
        {
            area: 'Security',
            check: 'ufw status',
            id: 'firewall',
            name: 'Firewall',
            want: 'Tailnet only',
        },
        { area: 'Security', check: 'sshd -T', id: 'login', name: 'Sign-in', want: 'SSH key only' },
        {
            area: 'System',
            check: 'unattended-upgrades --dry-run',
            id: 'updates',
            name: 'Security updates',
            want: 'Automatic',
        },
    ],
    macos: [
        {
            area: 'Security',
            check: 'fdesetup status',
            id: 'filevault',
            name: 'FileVault',
            want: 'On',
            where: 'System Settings › Privacy & Security › FileVault',
        },
        {
            area: 'Security',
            check: 'socketfilterfw --getglobalstate',
            id: 'firewall',
            name: 'Firewall',
            want: 'On, stealth mode',
            where: 'System Settings › Network › Firewall',
        },
        { area: 'Security', check: 'sshd -T', id: 'login', name: 'Remote login', want: 'Key only' },
        {
            area: 'Security',
            check: 'spctl --status',
            id: 'gatekeeper',
            name: 'Gatekeeper',
            want: 'On',
            where: 'System Settings › Privacy & Security',
        },
        {
            area: 'System',
            check: 'softwareupdate --list',
            id: 'updates',
            name: 'macOS updates',
            want: 'Installed within 7 days',
            where: 'System Settings › General › Software Update',
        },
    ],
};

const DEVICE: readonly Declared[] = [
    {
        area: 'System',
        check: 'pmset -g assertions',
        id: 'awake',
        name: 'Stays awake',
        want: 'While machines run',
        where: 'its Awake tab',
    },
    { area: 'System', check: 'df -h /', id: 'diskfree', name: 'Free disk', want: 'At least 15%' },
];

// invariant: the settings of a Machinefile are its system's base, a device's own, then one per program, account and
// piece of work it declares; unmeasured (none) when the source serves its system or one of those lists not, and on
// the engine source, where no call serves the base and device settings this page holds as the demo's table.
export function declaredOf(
    entry: LibraryEntry,
    kind: Kind,
    source: Fleet['source'],
): readonly Declared[] | undefined {
    if (source === 'engine') {
        return undefined;
    }
    const [system, programs, accounts, work] = [
        servedOf(entry.system),
        servedOf(entry.programs),
        servedOf(entry.accounts),
        servedOf(entry.work),
    ];
    if (
        system === undefined ||
        programs === undefined ||
        accounts === undefined ||
        work === undefined
    ) {
        return undefined;
    }
    return [
        ...(BASE[system] ?? []),
        ...(kind === 'device' ? DEVICE : []),
        ...programs.map(([name, version]) => ({
            area: 'Programs',
            check: `${name.toLowerCase().split(' ')[0] ?? name} --version`,
            id: `p:${name}`,
            name,
            want: version,
        })),
        ...accounts.map(([id, name]) => ({
            area: 'Accounts',
            check: id === 'github' ? 'gh auth status' : `${program} accounts list --service ${id}`,
            id: id === 'github' ? 'github' : `acct:${id}`,
            name,
            want: 'Signed in, from the vault',
        })),
        ...work.map(([id, name, want, check]) => ({
            area: 'Its work',
            check,
            id: `w:${id}`,
            name,
            want,
        })),
    ];
}

export function areasOf(
    declared: readonly Declared[],
): readonly (readonly [string, readonly string[]])[] {
    const areas = [...new Set(declared.map((one) => one.area))];
    return areas.map((area) => [
        area,
        declared.filter((one) => one.area === area).map((one) => one.name),
    ]);
}
