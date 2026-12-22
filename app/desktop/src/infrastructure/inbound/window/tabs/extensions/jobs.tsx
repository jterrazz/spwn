import { Dot, Section } from '@spwn/components/graphite';
import { useMemo } from 'react';
import type { ReactElement } from 'react';

import type { BackgroundJob } from '../../../../../application/fleet/exposed.ts';
import { plural } from '../../../../../application/fleet/said.ts';
import { Exposed } from './exposed.tsx';
import type { Here } from './here.tsx';

// invariant: the engine names every job that failed or lost its program, and only counts the others: with none named
// invariant: broken, none is.
function Found({ jobs }: { readonly jobs: readonly BackgroundJob[] }): ReactElement {
    const broken = jobs.filter((job) => job.broken === true);
    const others = jobs.filter((job) => job.broken !== true);
    return (
        <>
            <div className="row jobs-verdict">
                <Dot tone={broken.length === 0 ? 'ok' : 'warn'} />
                <b className="tx">
                    {broken.length === 0
                        ? 'No job failed'
                        : `${plural(broken.length, 'job')} to look at`}
                </b>
            </div>
            {broken.map((job, index) => (
                <div className="row" key={index}>
                    <span className="tx mono">{job.name}</span>
                    <span className="t2">{job.state}</span>
                </div>
            ))}
            {others.length === 0 ? null : (
                <div className="job-states">
                    {others.map((job, index) => (
                        <div className="row" key={index}>
                            <b className="tx">{job.name}</b>
                            <span className="t2">{job.state}</span>
                        </div>
                    ))}
                </div>
            )}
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
                        <Found jobs={jobs} />
                    )
                }
            </Exposed>
        </Section>
    );
}
