import { Button } from '@spwn/components/graphite';
import { useMemo } from 'react';
import type { ReactNode } from 'react';

import type { JournalEntry, LibraryEntry, Machine } from '../../../../application/fleet/model.ts';
import { servedOf } from '../../../../application/fleet/read.ts';
import type { Follow } from '../../../../application/fleet/read.ts';
import { awaiting } from '../../../../application/fleet/stage.ts';
import type { Setup } from '../../../../application/fleet/stage.ts';
import { actNamed } from '../../../../application/fleet/underway.ts';
import { isUnfinished } from '../../../../application/fleet/unfinished.ts';
import { Sign } from '../pages/library/sign.tsx';
import { useOpeners } from '../pages/machine/openers.tsx';
import { Computer } from '../parts/computer.tsx';
import { Icon } from '../parts/icons.tsx';
import { usePage, useRead } from '../shell/context.tsx';
import { Arrival } from './arrival.tsx';
import { SetupLine } from './line.tsx';
import { runningOn } from './read.ts';
import { useResume } from './resume.ts';
import type { Resumed as Props } from './resume.ts';
import { Under } from './under.tsx';

type Status = {
    readonly label: string;
    readonly active?: boolean;
    readonly held?: boolean;
    readonly ready?: boolean;
    readonly unsure?: boolean;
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
        const label =
            operation && actNamed(operation.label, (id) => (id === machine.id ? machine.name : id));
        return { label: label ?? 'Waiting for review', active: true };
    }
    // invariant: nothing says a computer between two powers will leave it, so its card stays still.
    if (machine.power !== 'running' && machine.power !== 'stopped') {
        return { label: 'Waiting for the computer to start or stop', active: true, unsure: true };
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
            life={status.active === true && status.unsure !== true ? 'waking' : 'asleep'}
            line={line ? <SetupLine at={setup.at} part={setup.part} /> : null}
            mark={<Sign entry={entry} />}
            says={<span role="status">{status.label}</span>}
            title={props.machine.name}
        />
    );
}

// value: whether a setup the Journal says was cut is still to continue: not on a machine that follows no file, nor on one
// value: that runs and matches its file.
function isCut({ journey, machine }: Props, lines: readonly JournalEntry[]): boolean {
    const file = journey.view.machinefiles?.[machine.id];
    const isMet =
        machine.power === 'running' && file !== undefined && servedOf(file.matches) === true;
    return isUnfinished(lines, machine) && file?.follows !== false && !isMet;
}

const Continue = ({ press }: { readonly press: () => void }): ReactNode => (
    <button className="lnk" onClick={press} type="button">
        Continue setup
    </button>
);

// invariant: a machine at rest has its Machinefile read by nothing, so the engine is asked once whether it follows one:
// invariant: with none, a press would start the machine and be refused. An answer that never comes leaves the way back.
function Known({
    followed,
    press,
}: {
    readonly followed: Follow<boolean>;
    readonly press: () => void;
}): ReactNode {
    const read = useRead(followed);
    const isLeft = read.kind === 'read' ? read.value : read.kind === 'unread';
    return isLeft ? <Continue press={press} /> : null;
}

// value: the usual page of a machine, with a way back into a setup that was cut.
function Usual({
    props,
    state,
    status,
}: {
    readonly props: Props;
    readonly state: ReturnType<typeof useResume>;
    readonly status: Status;
}): ReactNode {
    const { fleet } = usePage();
    const { id } = props.machine;
    const journal = useRead(fleet.journal);
    const followed = useMemo(() => fleet.followed?.(id), [fleet, id]);
    const lines = journal.kind === 'read' ? (servedOf(journal.value) ?? []) : [];
    const isOffered = isCut(props, lines) && state.setup?.ready !== true && status.active !== true;
    const isKnown =
        followed === undefined ||
        props.machine.power === 'running' ||
        props.journey.view.machinefiles?.[id] !== undefined;
    let way: ReactNode = null;
    if (isOffered) {
        way = isKnown ? (
            <Continue press={state.resume} />
        ) : (
            <Known followed={followed} press={state.resume} />
        );
    }
    return (
        <>
            {props.children}
            {way}
        </>
    );
}

// value: whether nothing of a setup is left to show: none was begun here, its owner left it, or it is installed and its
// value: computer rests since.
const over = ({ job, machine }: Props, setup: Setup | undefined): boolean =>
    (!job && !setup) ||
    setup?.left === true ||
    (setup?.ready === true && machine.power !== 'running') ||
    (setup?.check === true && setup.failed === undefined && machine.power === 'stopped');

// invariant: a setup of this window shows the computer alone, for nothing else is known of it yet. One found again
// invariant: later keeps the page of the machine under it.
export function SetupHeader(props: Props): ReactNode {
    const { job, journey, machine, children } = props;
    const { library, machinefiles } = journey.view;
    const state = useResume(props);
    const status = statusOf(props, state);
    const { setup, step } = state;
    if (over(props, setup)) {
        return <Usual props={props} state={state} status={status} />;
    }
    const file = machinefiles?.[machine.id];
    const id = (file && servedOf(file.file)) ?? job?.file;
    const entry = library.find((one) => one.id === id);
    const more = <More machine={machine} />;
    const { turns } = journey;
    const arrived = { entry, file: id, library, machine, more, step, turns };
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
