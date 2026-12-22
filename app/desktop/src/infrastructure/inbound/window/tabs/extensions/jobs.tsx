import { Section } from '@spwn/components/graphite';
import { useMemo } from 'react';
import type { ReactElement } from 'react';

import { Exposed } from './exposed.tsx';
import type { Here } from './here.tsx';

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
                            {jobs.map((job, index) => (
                                <div className="row" key={index}>
                                    <b className="tx">{job.name}</b>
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
