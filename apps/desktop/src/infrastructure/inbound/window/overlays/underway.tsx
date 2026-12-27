import { Row, RowText, Section } from '@spwn/components/graphite';
import type { ReactNode } from 'react';

import type { Operation } from '../../../../application/fleet/model.ts';
import { spoken } from '../parts/worded.tsx';
import { usePage } from '../shell/context.tsx';
import type { Creation } from './journey.tsx';

export function interrupted(operation: Operation): boolean {
    return (
        operation.ended !== undefined &&
        ['failed', 'cancelled', 'interrupted'].includes(operation.state ?? '')
    );
}

export function statusOf(job: Creation, pending: boolean): string {
    const { operation, retry } = job;
    if (pending) {
        const step = operation.steps[operation.step]?.name;
        return job.name === undefined
            ? (step ?? 'Working')
            : ['Creating', step].filter(Boolean).join(' · ');
    }
    return (
        retry?.refusal ??
        operation.said ??
        (interrupted(operation)
            ? 'Creation stopped. Review the machine list before retrying.'
            : 'Creation finished. Check Machines for its current status.')
    );
}

// value: a creation asked elsewhere has the engine's own words and no name of its own.
export function nameOf({ name, operation }: Creation, pending: boolean): string {
    return name ?? ((pending ? operation.label : '') || operation.target);
}

export function Underway({ jobs }: { readonly jobs: readonly Creation[] }): ReactNode {
    const { open } = usePage();
    const listed = jobs
        .map((job) => ({ job, pending: job.done !== true && job.operation.ended === undefined }))
        .filter(({ job, pending }) => pending || job.setup?.busy || job.retry !== undefined);
    if (listed.length === 0) {
        return null;
    }
    return (
        <Section title="New computers">
            {listed.map(({ job, pending }) => (
                <Row
                    key={job.operation.id}
                    open={() => {
                        open({ page: 'machine', machine: job.operation.target, tab: 'overview' });
                    }}
                    two
                >
                    <RowText
                        detail={job.setup?.label ?? spoken(statusOf(job, pending))}
                        title={nameOf(job, pending)}
                    />
                </Row>
            ))}
        </Section>
    );
}
