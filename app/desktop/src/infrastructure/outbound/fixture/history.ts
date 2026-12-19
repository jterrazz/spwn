import type { RawEntry, RawRule } from './shapes.ts';

// value: what the fleet does without the owner, and how it went last time (data.js `RULES`).
export const RULES: readonly RawRule[] = [
    {
        s: 'A machine that differs from its Machinefile raises a need.',
        k: 'Reports',
        on: 1,
        last: { t: ['night', 31 * 60e3], n: 9 },
    },
    {
        s: 'Security updates are installed every night.',
        k: 'Takes action',
        on: 1,
        last: { t: ['night', 12 * 60e3], n: 6, retried: 1 },
    },
    {
        s: 'A build bench older than a day is deleted.',
        k: 'Takes action',
        on: 1,
        last: { t: ['night', 36 * 60e3], n: 2 },
    },
    {
        s: 'A device under 15 % of free disk blocks a spawn.',
        k: 'Blocks',
        on: 1,
        last: { t: ['now', -(48 * 60e3)], n: 1 },
    },
    {
        s: 'A build bench never receives an account from the vault.',
        k: 'Blocks',
        on: 1,
        last: null,
    },
    { s: 'Unused system images are freed every Sunday.', k: 'Takes action', on: 0, last: null },
];

export const UPKEEP_AT = '03:00';

// value: who did what, where, how long, and which rule did it (data.js `HIST`).
export const JOURNAL: readonly RawEntry[] = [
    {
        t: ['now', -(6 * 60e3)],
        who: 'You',
        what: 'Opened a terminal',
        where: 'development-linux',
        d: 900,
    },
    {
        t: ['now', -(48 * 60e3)],
        who: 'You',
        what: 'Spawned a machine',
        where: 'tmp-bench4',
        d: 52_000,
        rule: 3,
    },
    {
        t: ['now', -(2.2 * 3600e3)],
        who: 'The release gate',
        what: 'Stopped',
        where: 'tmp-bench4',
        d: 4100,
    },
    {
        t: ['night', 40 * 60e3],
        who: 'Nightly upkeep',
        what: 'Deleted a bench older than a day',
        where: 'tmp-bench3',
        d: 3200,
        night: 1,
        rule: 2,
    },
    {
        t: ['night', 36 * 60e3],
        who: 'Nightly upkeep',
        what: 'Deleted a bench older than a day',
        where: 'tmp-bench2',
        d: 2900,
        night: 1,
        rule: 2,
    },
    {
        t: ['night', 31 * 60e3],
        who: 'Nightly upkeep',
        what: 'Checked every Machinefile',
        where: '9 machines',
        d: 41_000,
        night: 1,
        rule: 0,
    },
    {
        t: ['night', 22 * 60e3],
        who: 'Nightly upkeep',
        what: 'Applied Machinefile',
        where: 'development-linux',
        d: 184_000,
        night: 1,
    },
    {
        t: ['night', 12 * 60e3],
        who: 'Nightly upkeep',
        what: 'Installed security updates; one failed, then passed on retry',
        where: 'web-server',
        d: 61_000,
        night: 1,
        rule: 1,
        res: 'retried',
    },
    {
        t: ['night', -(3 * 3600e3)],
        who: 'You',
        what: 'Applied its Machinefile',
        where: 'web-server',
        d: 22_000,
    },
    {
        t: ['night', -(5 * 3600e3)],
        who: 'An agent',
        what: 'Restarted',
        where: 'development-linux',
        d: 14_000,
    },
];
