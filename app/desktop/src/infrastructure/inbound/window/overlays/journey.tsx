import { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';

import type { Machine, Operation } from '../../../../application/fleet/model.ts';
import type { Setup } from '../../../../application/fleet/stage.ts';
import { placed } from '../../../../application/fleet/viewed.ts';
import type { View } from '../../../../application/fleet/viewed.ts';
import type { Route } from '../../../../application/routes/route.ts';
import { Ahead } from '../pages/library/offer.tsx';
import { Sign } from '../pages/library/sign.tsx';
import { Computer } from '../parts/computer.tsx';
import { Worded } from '../parts/worded.tsx';
import { usePage } from '../shell/context.tsx';
import type { PageModule } from '../shell/modules.ts';
import type { Making } from '../shell/view.ts';
import type { Layering } from './held.ts';
import { SetupLine } from './line.tsx';
import { SetupHeader } from './progress.tsx';
import { runningOn } from './read.ts';
import { Disks, useStep } from './setup.tsx';
import type { Spawn } from './spawning.ts';
import { turnsOf } from './turns.ts';
import type { Turns } from './turns.ts';
import { nameOf, statusOf, Underway } from './underway.tsx';

export type Creation = {
    readonly operation: Operation;
    readonly name?: string;
    readonly file?: string;
    readonly approved?: true;
    readonly done?: true;
    readonly setup?: Setup;
    readonly retry?: Spawn;
};

export type Journey = {
    readonly alive: () => boolean;
    readonly record: (creation: Creation) => void;
    readonly jobs: readonly Creation[];
    readonly shown: Layering['shown'];
    readonly turns: Turns;
    readonly view: View;
};

export const JourneyGiven = createContext<Journey | null>(null);

const spawned = (view: View, target: string): Operation | undefined =>
    view.operations
        .filter((one) => one.spawn && one.target === target)
        .toSorted((a, b) => b.started - a.started)[0];

// invariant: only a creation asked in this window is one of its setups, for as long as its computer was not made again
// invariant: elsewhere.
const creations = (view: View, submitted: readonly Creation[]): readonly Creation[] =>
    submitted.flatMap((job) => {
        const { id, started, target } = job.operation;
        const latest = spawned(view, target);
        if (latest === undefined || latest.id === id) {
            return [{ ...job, operation: latest ?? job.operation }];
        }
        return latest.started > started ? [] : [job];
    });

// invariant: a computer made again under the same name inherits nothing: what ends late on the one before is dropped.
function recorded(before: readonly Creation[], creation: Creation): readonly Creation[] {
    const { started, target } = creation.operation;
    const held = before.find((one) => one.operation.target === target);
    return held !== undefined && held.operation.started > started
        ? before
        : [...before.filter((one) => one !== held), creation];
}

export function useJourneys(
    pages: readonly PageModule[],
    view: View,
    shown: Layering['shown'],
): readonly [readonly PageModule[], Journey] {
    const alive = useRef(true);
    useEffect(() => {
        alive.current = true;
        return () => {
            alive.current = false;
        };
    }, []);
    const [turns] = useState(turnsOf);
    const [submitted, set] = useState<readonly Creation[]>([]);
    const jobs = creations(view, submitted);
    const record = (creation: Creation): void => {
        set((before) => recorded(before, creation));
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
    return [wrapped, { alive: () => alive.current, jobs, record, shown, turns, view }];
}

function retryOf(job: Creation, view: View, machine: Machine | undefined): Spawn | undefined {
    const { operation, retry } = job;
    if (retry === undefined || runningOn(view, operation.target)) {
        return;
    }
    const { count, name } = retry;
    return count === 0 || machine?.name === name || machine?.id === name ? undefined : retry;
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
    const actions =
        pending && operation.cancellable && !busy ? (
            <button className="btn" onClick={cancel} type="button">
                Cancel creation
            </button>
        ) : again ? (
            <button
                className="btn"
                onClick={() => {
                    shown({ kind: 'spawn', spawn: again });
                }}
                type="button"
            >
                Review retry
            </button>
        ) : null;
    const entry = view.library.find((one) => one.id === job.file);
    return (
        <>
            <Computer
                actions={actions}
                life={pending ? 'waking' : 'asleep'}
                line={
                    pending && job.approved ? (
                        <SetupLine
                            at={0}
                            part={operation.step / Math.max(1, operation.steps.length)}
                        />
                    ) : null
                }
                mark={<Sign entry={entry} />}
                says={
                    <span role="status">
                        <Worded said={message || statusOf(job, pending)} />
                    </span>
                }
                title={nameOf(job, pending)}
            />
            {pending ? <Ahead file={job.file} library={view.library} /> : null}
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
                {children}
                <Underway jobs={jobs} />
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

// value: the page of a computer this window did not ask for: its usual one, or the creation under way elsewhere.
function Unasked({
    children,
    id,
    journey,
    machine,
}: {
    readonly children: ReactNode;
    readonly id: string;
    readonly journey: Journey;
    readonly machine: Machine | undefined;
}): ReactNode {
    const making = machine ? undefined : spawned(journey.view, id);
    if (making !== undefined && making.ended === undefined) {
        return <Progress job={{ operation: making }} journey={journey} machine={undefined} />;
    }
    return machine && machine.life !== 'temporary' ? (
        <SetupHeader journey={journey} machine={machine}>
            {children}
        </SetupHeader>
    ) : (
        children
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
        return (
            <Unasked id={id} journey={journey} machine={machine}>
                {children}
            </Unasked>
        );
    }
    const pending = job.done !== true && job.operation.ended === undefined;
    // invariant: a computer whose setup began was there, so with none left its page says that it is gone.
    if (!machine && job.setup !== undefined && job.retry === undefined) {
        return children;
    }
    if (!machine || pending) {
        return <Progress job={job} journey={journey} machine={machine} />;
    }
    return (
        <SetupHeader
            job={job}
            journey={journey}
            machine={machine}
            retry={retryOf(job, view, machine)}
        >
            {children}
        </SetupHeader>
    );
}

const stopped = ({ busy, left, ready }: Setup): boolean =>
    busy !== true && left !== true && ready !== true;

const NONE: Making = { creating: {}, waiting: [] };

// value: what the frame says of the computers of this window: the name of each one still being made, by the address its
// value: page already has, and those whose setup stopped until their owner looks at it.
export function makingIn({ jobs }: Journey): Making {
    if (jobs.length === 0) {
        return NONE;
    }
    const named = jobs.filter(
        ({ name, operation }) => name !== undefined || operation.ended === undefined,
    );
    return {
        creating: Object.fromEntries(named.map((job) => [job.operation.target, nameOf(job, true)])),
        waiting: jobs
            .filter(({ setup }) => setup !== undefined && stopped(setup))
            .map(({ operation }) => operation.target),
    };
}
