import { Button } from '@spwn/components/graphite';
import type { ReactNode } from 'react';

import { changesSaid } from '../../../../application/fleet/changed.ts';
import type { Change } from '../../../../application/fleet/changed.ts';
import type { LibraryEntry, Machine } from '../../../../application/fleet/model.ts';
import { servedOf } from '../../../../application/fleet/read.ts';
import { awaiting } from '../../../../application/fleet/setup.ts';
import type { Setup } from '../../../../application/fleet/setup.ts';
import { Ahead } from '../pages/library/offer.tsx';
import { Sign } from '../pages/library/sign.tsx';
import { identity } from '../pages/library/title.ts';
import { useOpeners } from '../pages/machine/openers.tsx';
import { Computer } from '../parts/computer.tsx';
import { Icon } from '../parts/icons.tsx';
import { Arrival } from './arrival.tsx';
import { SetupLine } from './line.tsx';
import { matching } from './next.ts';
import { runningOn } from './read.ts';
import { useResume } from './resume.ts';
import type { Resumed as Props } from './resume.ts';

type Status = {
    readonly label: string;
    readonly active?: boolean;
    readonly held?: boolean;
    readonly ready?: boolean;
};

function statusOf(props: Props, state: ReturnType<typeof useResume>): Status {
    const { journey, machine } = props;
    const { busy, setup } = state;
    const operation = runningOn(journey.view, machine.id);
    if (setup?.busy === true) {
        return { label: setup.label, active: true };
    }
    // invariant: a computer that is ready stays so while it is looked at again.
    if (setup?.ready === true && machine.power === 'running') {
        return { label: 'Ready', ready: true };
    }
    if (operation || busy) {
        return { label: operation?.label ?? 'Waiting for review', active: true };
    }
    if (machine.power !== 'running' && machine.power !== 'stopped') {
        return { label: 'Waiting for the computer to start or stop', active: true };
    }
    return settled(state, props);
}

const pausedBy = (setup?: Setup) =>
    setup?.review === true && setup.differs === undefined ? undefined : setup?.label;

function settled({ setup, next, waits }: ReturnType<typeof useResume>, { job }: Props): Status {
    if (setup?.old === true) {
        return waits
            ? { label: 'Paused', held: true }
            : { label: 'Paused · The list of computers is back' };
    }
    if (setup?.ready === true) {
        return { label: next };
    }
    return { label: pausedBy(setup) ?? job?.retry?.refusal ?? next };
}

function More({ machine }: { readonly machine: Machine }): ReactNode {
    const { menu } = useOpeners();
    return (
        <button
            aria-haspopup="menu"
            aria-label={`More actions for ${machine.name}`}
            className="btn more"
            onClick={(event) => {
                menu(machine.id, event.currentTarget);
            }}
            type="button"
        >
            ⋯
        </button>
    );
}

// value: the one way forward, named by what it opens.
function onward({ setup }: ReturnType<typeof useResume>, { label }: Status): string {
    if (setup?.differs !== undefined) {
        return 'Review the change…';
    }
    return label === awaiting ? 'Review the plan…' : 'Continue';
}

function Actions({
    props,
    state,
    status,
}: {
    readonly props: Props;
    readonly state: ReturnType<typeof useResume>;
    readonly status: Status;
}): ReactNode {
    const { terminal } = useOpeners();
    const { machine, journey, retry } = props;
    const { id, power } = machine;
    return (
        <>
            {status.active === true || status.held === true ? null : (
                <Button press={state.resume} weight="primary">
                    {onward(state, status)}
                </Button>
            )}
            {status.active !== true && retry ? (
                <Button
                    press={() => {
                        journey.shown({ kind: 'spawn', spawn: retry });
                    }}
                >
                    Review retry
                </Button>
            ) : null}
            {status.active !== true && power === 'running' ? (
                <Button
                    icon={<Icon name="term" />}
                    press={() => {
                        terminal(id);
                    }}
                >
                    Open terminal
                </Button>
            ) : null}
            <More machine={machine} />
        </>
    );
}

// value: a setup on its way: what it does or waits for, on the card of the computer.
function Going({
    entry,
    props,
    state,
    status,
}: {
    readonly entry: LibraryEntry | undefined;
    readonly props: Props;
    readonly state: ReturnType<typeof useResume>;
    readonly status: Status;
}): ReactNode {
    const { setup } = state;
    const line = setup?.busy === true && setup.at !== undefined;
    return (
        <Computer
            actions={<Actions props={props} state={state} status={status} />}
            life={status.active === true ? 'waking' : 'asleep'}
            line={line ? <SetupLine at={setup.at} part={setup.part} /> : null}
            mark={<Sign entry={entry} />}
            says={<span role="status">{status.label}</span>}
            title={props.machine.name}
        />
    );
}

// value: the most things said by name before the rest is counted.
const MOST = 3;

const countOf = (count: number): string =>
    `${count === 1 ? '1 thing is' : `${String(count)} things are`} not as you were shown.`;

// invariant: what changed is said in plain words. The engine's own sentences stay whole, one press away.
function Differs({
    changes,
    library,
}: {
    readonly changes: readonly Change[];
    readonly library: readonly LibraryEntry[];
}): ReactNode {
    const named = (about: string): string => {
        const entry = library.find(({ name }) => name === about);
        return entry ? identity(entry).title : about.replace('@spwn/', '');
    };
    const said = changesSaid(changes, named);
    const more = said.length - MOST;
    return (
        <section className="differs">
            <h2>Something changed</h2>
            {said.slice(0, MOST).map((line) => (
                <p key={line}>{line}</p>
            ))}
            {more > 0 ? <p>And {more} more.</p> : null}
            <p>{said.length === 0 ? countOf(changes.length) : null} Nothing was installed.</p>
            <details className="exact">
                <summary className="lnk">What changed, word for word</summary>
                <ul>
                    {changes.map(({ says }) => (
                        <li key={says}>{says}</li>
                    ))}
                </ul>
            </details>
        </section>
    );
}

// value: what is there to read under a computer on its way: what parts its plan from the one shown, then what it will do.
function Under({
    file,
    library,
    setup,
}: {
    readonly file: string | undefined;
    readonly library: readonly LibraryEntry[];
    readonly setup: Setup | undefined;
}): ReactNode {
    if (setup === undefined) {
        return null;
    }
    const changes = setup.differs ?? [];
    return (
        <>
            {changes.length === 0 ? null : <Differs changes={changes} library={library} />}
            <Ahead file={file} library={library} />
        </>
    );
}

// value: the usual page of a machine, with a way back into a setup that never ended.
function Usual({
    props,
    state,
    status,
}: {
    readonly props: Props;
    readonly state: ReturnType<typeof useResume>;
    readonly status: Status;
}): ReactNode {
    const { children, journey, machine } = props;
    const done = state.setup?.ready === true || matching(journey.view.machinefiles?.[machine.id]);
    return (
        <>
            {children}
            {status.active === true || done ? null : (
                <button className="lnk" onClick={state.resume} type="button">
                    Continue setup
                </button>
            )}
        </>
    );
}

// value: whether nothing of a setup is left to show: none was begun here, or its owner left it.
const over = (job: Props['job'], setup: Setup | undefined): boolean =>
    (!job && !setup) || setup?.left === true;

// invariant: a setup of this window shows the computer alone, for nothing else is known of it yet. One found again
// invariant: later keeps the page of the machine under it.
export function SetupHeader(props: Props): ReactNode {
    const { job, journey, machine, children } = props;
    const { library, machinefiles } = journey.view;
    const state = useResume(props);
    const status = statusOf(props, state);
    const { setup, step } = state;
    if (over(job, setup)) {
        return <Usual props={props} state={state} status={status} />;
    }
    const file = machinefiles?.[machine.id];
    const id = (file && servedOf(file.file)) ?? job?.file;
    const entry = library.find((one) => one.id === id);
    const arrived = { entry, file: id, library, machine, more: <More machine={machine} />, step };
    return (
        <div className="setup-overview">
            {setup && status.ready === true ? (
                <Arrival {...arrived} setup={setup} />
            ) : (
                <Going entry={entry} props={props} state={state} status={status} />
            )}
            {status.ready === true ? null : <Under file={id} library={library} setup={setup} />}
            {setup ? null : children}
        </div>
    );
}
