import { Dot, Section } from '@spwn/components/graphite';
import { useMemo } from 'react';
import type { ReactElement } from 'react';

import type { BackgroundJob } from '../../../../../application/fleet/exposed.ts';
import { plural } from '../../../../../application/fleet/said.ts';
import { Exposed } from './exposed.tsx';
import type { Here } from './here.tsx';
import { Offer } from './offer.tsx';

const total = (jobs: readonly BackgroundJob[]): number =>
    jobs.reduce((sum, job) => sum + (job.many ?? 1), 0);

// value: the jobs of each app, by its name, those that run first.
function byApp(jobs: readonly BackgroundJob[]) {
    const apps = new Map<string, BackgroundJob[]>();
    for (const job of jobs) {
        if (job.app !== undefined) {
            apps.set(job.app, [...(apps.get(job.app) ?? []), job]);
        }
    }
    return [...apps]
        .map(([app, held]) => ({ app, held, running: held.some((job) => job.running === true) }))
        .toSorted((a, b) => Number(b.running) - Number(a.running) || a.app.localeCompare(b.app));
}

// invariant: only a job of a machine is offered to be removed: the engine never removes one of this Mac, nor its own.
function Named({ here, job }: { readonly here: Here; readonly job: BackgroundJob }): ReactElement {
    return (
        <div className="row">
            <span className="tx mono">{job.name}</span>
            <span className="t2">{job.state}</span>
            {here.spot.isDevice || job.own === true || job.many !== undefined ? null : (
                <Offer
                    call={{
                        inputs: { label: job.name, on: here.spot.id },
                        name: 'automations.remove',
                    }}
                    here={here}
                    row
                >
                    Remove…
                </Offer>
            )}
        </div>
    );
}

function Verdict({
    here,
    jobs,
}: {
    readonly here: Here;
    readonly jobs: readonly BackgroundJob[];
}): ReactElement {
    const broken = jobs.filter((job) => job.broken === true);
    const running = jobs.filter((job) => job.running === true).length;
    const counted = jobs.some((job) => job.many !== undefined);
    return (
        <>
            <div className="row jobs-verdict">
                <Dot tone={broken.length === 0 ? 'ok' : 'warn'} />
                <b className="tx">
                    {broken.length === 0
                        ? 'No job failed'
                        : `${plural(broken.length, 'job')} to look at`}
                </b>
                <span className="t2">
                    {plural(total(jobs), 'job')}
                    {counted ? '' : ` · ${String(running)} running now`}
                </span>
            </div>
            {broken.map((job, index) => (
                <Named here={here} job={job} key={index} />
            ))}
        </>
    );
}

// value: the jobs of no app Spwn knows, folded under their count, each by the name the machine gives it.
function Others({
    here,
    jobs,
}: {
    readonly here: Here;
    readonly jobs: readonly BackgroundJob[];
}): null | ReactElement {
    if (jobs.length === 0) {
        return null;
    }
    return (
        <details className="other-jobs">
            <summary className="disc">
                {`${plural(total(jobs), 'other job')} Spwn does not recognise`}
            </summary>
            {jobs
                .filter((job) => job.many === undefined)
                .map((job, index) => (
                    <Named here={here} job={job} key={index} />
                ))}
        </details>
    );
}

// invariant: what failed comes first, then the apps a person can recognise, then the rest, folded.
function Found({
    here,
    jobs,
}: {
    readonly here: Here;
    readonly jobs: readonly BackgroundJob[];
}): ReactElement {
    const well = jobs.filter((job) => job.broken !== true);
    return (
        <>
            <Verdict here={here} jobs={jobs} />
            {byApp(well).map(({ app, held, running }) => (
                <div className="row" key={app}>
                    <b className="tx">{app}</b>
                    <span className="t2">
                        {running ? 'Running' : 'Waiting'}
                        {held.length > 1 ? ` · ${plural(held.length, 'job')}` : ''}
                    </span>
                </div>
            ))}
            <Others here={here} jobs={well.filter((job) => job.app === undefined)} />
        </>
    );
}

export function Jobs({ here }: { readonly here: Here }): ReactElement {
    const { fleet } = here.held;
    const follow = useMemo(() => fleet.automations(here.spot.id), [fleet, here.spot.id]);
    return (
        <Section
            description={`What ${here.spot.name} runs on its own, with no window.`}
            title="Background jobs"
        >
            <Exposed follow={follow} unserved="Background jobs are unavailable here.">
                {(jobs) =>
                    jobs.length === 0 ? (
                        <p className="empty">No background jobs.</p>
                    ) : (
                        <Found here={here} jobs={jobs} />
                    )
                }
            </Exposed>
        </Section>
    );
}
