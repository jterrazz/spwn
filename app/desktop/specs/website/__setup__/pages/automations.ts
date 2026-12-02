import type { Asked, Cell, PageDocument } from '@spwn/core/extension/display';

import {
    badge,
    call,
    plain,
    pressed,
    quiet,
} from '../../../../src/infrastructure/outbound/demo/cells.ts';
import { counted, machine, scope, scoped, shows } from './scoped.ts';

// value: the jobs of the accepted Automations page, failing first: the job, its machine, when it runs, its kind, its
// value: last run, and whether it is one of the owner's, which can be removed.
const JOBS: readonly {
    readonly job: string;
    readonly kind: Cell;
    readonly last: string;
    readonly on: string;
    readonly own: boolean;
    readonly runs: string;
}[] = [
    {
        job: 'backup-sync',
        kind: badge('bad', 'Failing'),
        last: 'exit 1 at 13:00',
        on: 'Mac mini',
        own: true,
        runs: 'every 1 h',
    },
    {
        job: 'Updater of an app you removed',
        kind: badge('warn', 'Orphan'),
        last: 'its program is gone',
        on: 'This Mac',
        own: true,
        runs: 'at login',
    },
    {
        job: 'com.old.helper',
        kind: badge('warn', 'Orphan'),
        last: 'its program is gone',
        on: 'linux-dev',
        own: true,
        runs: 'at boot',
    },
    {
        job: 'com.example.sync',
        kind: badge('plain', 'Unknown'),
        last: 'ok at 14:45',
        on: 'This Mac',
        own: true,
        runs: 'every 15 min',
    },
    {
        job: 'Spwn engine',
        kind: badge('ok', 'Spwn'),
        last: 'running',
        on: 'This Mac',
        own: false,
        runs: 'at login',
    },
    {
        job: 'Tailscale',
        kind: badge('plain', 'Known app'),
        last: 'running',
        on: 'This Mac',
        own: false,
        runs: 'at login',
    },
    {
        job: 'docker',
        kind: badge('plain', 'Known app'),
        last: 'running',
        on: 'linux-dev',
        own: false,
        runs: 'at boot',
    },
];

// value: the tones of a kind of job that needs a look: one that fails, and one whose program is gone.
const LOOKED = new Set(['bad', 'warn']);

/** The page of Automations: what runs by itself on each machine shown, and the button that removes one of the owner's. */
export function automations(asked: Asked): PageDocument {
    const picked = scoped(asked);
    const jobs = JOBS.filter((job) => shows(job.on, picked));
    const machines = new Set(jobs.map((job) => job.on)).size;
    const looks = jobs.filter(
        (job) => job.kind.kind === 'badge' && LOOKED.has(job.kind.tone),
    ).length;
    return {
        blocks: [
            {
                columns: ['Job', 'Machine', 'Runs', 'Kind', 'Last run', ''],
                kind: 'table',
                none: "Nothing runs by itself on this machine, Apple's own left out.",
                rows: jobs.map((job) => [
                    plain(job.job),
                    machine(job.on),
                    quiet(job.runs),
                    job.kind,
                    quiet(job.last),
                    job.own
                        ? pressed(
                              call('Remove', 'automations.remove', {
                                  arguments: { label: job.job },
                                  asks: { kind: 'yes' },
                                  target: job.on,
                                  weight: 'danger',
                              }),
                          )
                        : quiet(''),
                ]),
                title: '',
            },
        ],
        says: `${counted(jobs.length, 'job', 'jobs')} on ${counted(machines, 'machine', 'machines')}, failing first · ${looks} ${looks === 1 ? 'needs' : 'need'} a look · Apple's own left out`,
        scope: scope(picked),
    };
}
