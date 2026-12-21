import { Section } from '@spwn/components/graphite';
import { useMemo } from 'react';
import type { ReactElement } from 'react';

import { Exposed } from './exposed.tsx';
import type { Here } from './here.tsx';

const names: Readonly<Record<string, string>> = {
    spwn: 'Spwn',
    known: 'Known apps',
    unknown: 'Other jobs',
};
export function Jobs({ here }: { readonly here: Here }): ReactElement {
    const { fleet } = here.held;
    const follow = useMemo(() => fleet.automations(here.spot.id), [fleet, here.spot.id]);
    return (
        <Section title="Background jobs">
            <Exposed follow={follow} unserved="Background jobs are unavailable here.">
                {(jobs) =>
                    jobs.length === 0 ? (
                        <p className="empty">No background jobs.</p>
                    ) : (
                        <div className="job-states">
                            {jobs.map((job) => (
                                <div className="row" key={job.name}>
                                    <b className="tx">{names[job.name] ?? job.name}</b>
                                    <span className="t2">{job.state}</span>
                                </div>
                            ))}
                        </div>
                    )
                }
            </Exposed>
        </Section>
    );
}
