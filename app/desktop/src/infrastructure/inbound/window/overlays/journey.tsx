import { PageHead, Section } from '@spwn/components/graphite';
import { createContext, useContext, useMemo, useState } from 'react';
import type { ReactElement, ReactNode } from 'react';

import type { Machine, Operation } from '../../../../application/fleet/model.ts';
import { placed } from '../../../../application/fleet/viewed.ts';
import type { View } from '../../../../application/fleet/viewed.ts';
import type { Route } from '../../../../application/routes/route.ts';
import { usePage } from '../shell/context.tsx';
import type { PageModule } from '../shell/modules.ts';
import type { Layering } from './held.ts';
import { runningOn } from './read.ts';
import { Disks, Setup, useStep } from './setup.tsx';
import type { Spawn } from './spawning.ts';

export type Creation = {
    readonly operation: Operation;
    readonly name?: string;
    readonly done?: true;
    readonly retry?: Spawn;
};

export type Journey = {
    readonly record: (creation: Creation) => void;
    readonly jobs: readonly Creation[];
    readonly shown: Layering['shown'];
    readonly view: View;
};

export const JourneyGiven = createContext<Journey | null>(null);

function latest(view: View) {
    const jobs = new Map<string, Creation>();
    for (const operation of view.operations) {
        if (!operation.spawn || !operation.target) {
            continue;
        }
        const previous = jobs.get(operation.target);
        if (!previous || operation.started >= previous.operation.started) {
            jobs.set(operation.target, { operation });
        }
    }
    return jobs;
}
function creations(view: View, submitted: readonly Creation[]) {
    const jobs = latest(view);
    for (const job of submitted) {
        const { target, id } = job.operation;
        const observed = jobs.get(target)?.operation;
        if (!observed || observed.id === id || observed.started <= job.operation.started) {
            jobs.set(target, { ...job, operation: observed?.id === id ? observed : job.operation });
        }
    }

    return jobs;
}

// invariant: a restored operation is information only. No approval or call is restored.
export function useJourneys(
    pages: readonly PageModule[],
    view: View,
    shown: Layering['shown'],
): readonly [readonly PageModule[], Journey] {
    const [submitted, set] = useState<readonly Creation[]>([]);
    const jobs = creations(view, submitted);
    const record = (creation: Creation): void => {
        set((before) => [
            ...before.filter((one) => one.operation.target !== creation.operation.target),
            creation,
        ]);
    };
    const wrapped = useMemo(
        () =>
            pages.map(({ Page, routes }: PageModule) => ({
                routes,
                Page: ({ route }: { readonly route: Route }) => (
                    <JourneyPage route={route}>
                        <Page route={route} />
                    </JourneyPage>
                ),
            })),
        [pages],
    );
    return [wrapped, { jobs: [...jobs.values()], view, shown, record }];
}

function interrupted(operation: Operation): boolean {
    return (
        operation.ended !== undefined &&
        ['failed', 'cancelled', 'interrupted'].includes(operation.state ?? '')
    );
}

function retryOf(job: Creation, view: View, machine: Machine | undefined): Spawn | undefined {
    const { operation, retry } = job;
    if (runningOn(view, operation.target)) {
        return;
    }
    if (retry !== undefined) {
        if (retry.count === 0 || machine?.name === retry.name || machine?.id === retry.name) {
            return;
        }
        return retry;
    }
    if (!machine && interrupted(operation)) {
        return {
            count: 1,
            device: '',
            machinefile: '',
            name: operation.target,
            request: undefined,
        };
    }
    return undefined;
}

function statusOf(job: Creation, pending: boolean): string {
    const { operation, retry } = job;
    if (pending) {
        return [operation.label, operation.steps[operation.step]?.name].filter(Boolean).join(' · ');
    }
    return (
        retry?.refusal ??
        operation.said ??
        (interrupted(operation)
            ? 'Creation stopped. Review the machine list before retrying.'
            : 'Creation finished. Check Machines for its current status.')
    );
}

function Progress({
    job,
    journey,
    machine,
}: {
    readonly job: Creation;
    readonly journey: Journey;
    readonly machine: Machine | undefined;
}): ReactNode {
    const { operation } = job;
    const { view, shown } = journey;
    const { busy, message, run } = useStep(view);
    const pending = job.done !== true && operation.ended === undefined;
    const again = retryOf(job, view, machine);
    const cancel = (): void => {
        run({ name: 'operations.cancel', inputs: { id: operation.id } });
    };
    if (!pending && !job.retry && machine) {
        return null;
    }
    return (
        <Section title={pending ? 'Creating machine' : 'Creation'}>
            <div className="row">
                <span role="status">{statusOf(job, pending)}</span>
                {pending && operation.cancellable && !busy ? (
                    <button className="btn" onClick={cancel} type="button">
                        Cancel creation
                    </button>
                ) : null}
                {again ? (
                    <button
                        className="btn"
                        onClick={() => {
                            shown({ kind: 'spawn', spawn: again });
                        }}
                        type="button"
                    >
                        Review retry
                    </button>
                ) : null}
            </div>
            {message ? <p role="status">{message}</p> : null}
        </Section>
    );
}

function Batches({ jobs }: { readonly jobs: readonly Creation[] }): ReactElement {
    const { open } = usePage();
    const listed = jobs.filter(
        ({ operation, done, retry }) =>
            retry !== undefined || (done !== true && operation.ended === undefined),
    );
    return (
        <>
            {listed.map(({ operation }) => (
                <button
                    className="lnk"
                    key={operation.id}
                    onClick={() => {
                        open({ page: 'machine', machine: operation.target, tab: 'overview' });
                    }}
                    type="button"
                >
                    View creation · {operation.target}
                </button>
            ))}
        </>
    );
}

function JourneyPage({
    children,
    route,
}: {
    readonly children: ReactNode;
    readonly route: Route;
}): ReactNode {
    const journey = useContext(JourneyGiven);
    const { fleet } = usePage();
    if (!journey || fleet.source !== 'engine') {
        return children;
    }
    const { view, jobs } = journey;
    if (route.page === 'machines') {
        return (
            <>
                <Batches jobs={jobs} />
                {children}
                <Disks view={view} />
            </>
        );
    }
    if (route.page !== 'machine' || route.tab !== 'overview') {
        return children;
    }
    return (
        <GuestPage id={route.machine} journey={journey} key={route.machine}>
            {children}
        </GuestPage>
    );
}
function GuestPage({
    children,
    id,
    journey,
}: {
    readonly children: ReactNode;
    readonly id: string;
    readonly journey: Journey;
}): ReactNode {
    const { view, jobs } = journey;
    const { machine, device } = placed(view, id);
    const job = jobs.find((one) => one.operation.target === id);
    if (device && !device.local) {
        return children;
    }
    if (!job) {
        return machine ? (
            <>
                <details>
                    <summary className="lnk">Continue setup</summary>
                    <Setup journey={journey} key={machine.id} machine={machine} />
                </details>
                {children}
            </>
        ) : (
            children
        );
    }
    return (
        <>
            {machine ? null : <PageHead title={job.name ?? id} />}
            <Progress job={job} journey={journey} machine={machine} />
            {machine && (job.done === true || job.operation.ended !== undefined) ? (
                <Setup journey={journey} key={machine.id} machine={machine} />
            ) : null}
            {machine ? children : null}
        </>
    );
}
