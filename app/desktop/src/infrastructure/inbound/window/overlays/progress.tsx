import { Button, PageHead } from '@spwn/components/graphite';
import { useState } from 'react';
import type { ReactNode } from 'react';

import type { Ran } from '../../../../application/fleet/gateway.ts';
import type { Call, Machine, MachineMachinefile } from '../../../../application/fleet/model.ts';
import type { Attempt } from '../../../../application/fleet/read.ts';
import { servedOf } from '../../../../application/fleet/read.ts';
import { reviewed } from '../../../../application/fleet/reviewed.ts';
import { checkedSetup, STAGES } from '../../../../application/fleet/setup.ts';
import type { Setup } from '../../../../application/fleet/setup.ts';
import type { View } from '../../../../application/fleet/viewed.ts';
import { useOpeners } from '../pages/machine/openers.tsx';
import { Icon } from '../parts/icons.tsx';
import { useAttempt } from '../parts/review.ts';
import { usePage } from '../shell/context.tsx';
import type { PageContext } from '../shell/context.tsx';
import type { Creation, Journey } from './journey.tsx';
import { SetupLine } from './line.tsx';
import { iconOf } from './listing.tsx';
import { runningOn } from './read.ts';
import type { Spawn } from './spawning.ts';

type Props = {
    readonly children: ReactNode;
    readonly job?: Creation;
    readonly journey: Journey;
    readonly machine: Machine;
    readonly retry?: Spawn | undefined;
};

const matching = (file: MachineMachinefile | undefined): boolean =>
    file !== undefined && servedOf(file.matches) === true;

const running = 'Running · Review the installation plan';
const installed = 'Installed · Checks remain';

const applying = (id: string): Call => ({
    name: 'machinefile.apply',
    inputs: { machines: [id] },
});
const checking = (id: string): Call => ({ name: 'checks.run', inputs: { machine: id } });

function nextStep(
    machine: Machine,
    file: MachineMachinefile | undefined,
    setup?: Setup,
): { readonly label: string; readonly call?: Call } {
    const { id, power } = machine;
    if (power === 'stopped') {
        return {
            label: 'Stopped · Start to continue setup',
            call: { name: 'machines.start', inputs: { name: id } },
        };
    }
    if (file?.follows === false) {
        return { label: 'Choose a Machinefile' };
    }
    if (setup?.check === true || file?.plan?.steps.length === 0 || matching(file)) {
        return {
            label: installed,
            call: checking(id),
        };
    }
    return {
        label: running,
        call: applying(id),
    };
}

const doing: Readonly<Record<string, Setup>> = {
    'machines.start': { label: 'Starting', busy: true, at: STAGES.start },
    'machinefile.apply': { label: 'Installing', busy: true, at: STAGES.install },
    'checks.run': { label: 'Checking', busy: true, at: STAGES.check },
};

function after(ran: Ran, call: Call, id: string): Setup {
    if (ran.kind === 'refused') {
        return { label: ran.said };
    }
    if (call.name === 'checks.run') {
        return checkedSetup(ran, id);
    }
    return call.name === 'machines.start' ? { label: running } : { label: installed, check: true };
}

type Stepping = Pick<PageContext, 'ask' | 'fleet'> & {
    readonly alive: () => boolean;
    readonly follows: boolean;
    readonly id: string;
    readonly label: string;
    readonly step: (value: Setup) => void;
    readonly view: View;
};

async function advance(
    call: Call,
    attempt: Attempt,
    { alive, ask, fleet, follows, id, label, step, view }: Stepping,
): Promise<Call | undefined> {
    const act = await reviewed(call, view, fleet, attempt);
    if (attempt.signal.aborted) {
        return;
    }
    if (!act) {
        step({ label: 'Nothing to install · Checks remain', check: true });
        return checking(id);
    }
    const answer = await ask(act);
    if (!answer || !alive()) {
        return;
    }
    step(doing[call.name] ?? { label, busy: true });
    const ran = await fleet.run(act.call, answer, undefined, () => undefined);
    step(after(ran, call, id));
    if (ran.kind === 'refused' || call.name === 'checks.run' || !follows) {
        return;
    }
    return call.name === 'machines.start' ? applying(id) : checking(id);
}

function useResume({ job, journey, machine }: Props) {
    const { ask, begin, fleet } = usePage();
    const { start } = useAttempt();
    const [busy, setBusy] = useState(false);
    const [local, setLocal] = useState<Setup>();
    const { view, shown, record } = journey;
    const { id } = machine;
    const setup = job?.setup ?? local;
    const file = view.machinefiles?.[id];
    const next = nextStep(machine, file, setup);
    const step = (value: Setup): void => {
        if (job) {
            record({ ...job, done: true, setup: value });
        } else {
            setLocal(value);
        }
    };
    const stepping = {
        alive: journey.alive,
        ask,
        fleet,
        follows: file?.follows !== false,
        id,
        label: next.label,
        step,
        view,
    };
    // invariant: Continue carries no approval. Each remaining step is read and asked again, and the first one declined,
    // invariant: refused or unread ends it.
    const resume = (): void => {
        const { call } = next;
        if (!call) {
            shown({ kind: 'machinefile', changing: { machine: id } });
            return;
        }
        const attempt = start(resume);
        setBusy(true);
        begin(async () => {
            try {
                let left: Call | undefined = call;
                while (left && !attempt.signal.aborted) {
                    left = await advance(left, attempt, stepping);
                }
            } catch (error) {
                if (attempt.signal.aborted) {
                    return;
                }
                step({ label: error instanceof Error ? error.message : String(error) });
            } finally {
                if (!attempt.signal.aborted) {
                    setBusy(false);
                }
            }
        });
    };
    return { busy, next: next.label, resume, setup };
}

type Status = { readonly label: string; readonly active?: boolean; readonly ready?: boolean };

function statusOf(props: Props, state: ReturnType<typeof useResume>): Status {
    const { journey, machine } = props;
    const { busy, setup } = state;
    const operation = runningOn(journey.view, machine.id);
    if (setup?.busy === true) {
        return { label: setup.label, active: true };
    }
    if (operation || busy) {
        return { label: operation?.label ?? 'Waiting for review', active: true };
    }
    if (machine.power !== 'running' && machine.power !== 'stopped') {
        return { label: 'Waiting for the computer to start or stop', active: true };
    }
    return settled(state, props);
}

function settled({ setup, next }: ReturnType<typeof useResume>, { job, machine }: Props) {
    if (setup?.ready === true) {
        if (machine.power !== 'running') {
            return { label: next };
        }
        const programs = setup.installed ?? [];
        return {
            label: programs.length > 0 ? `Ready · Installed ${programs.join(', ')}` : 'Ready',
            ready: true,
        };
    }
    return { label: setup?.label ?? job?.retry?.refusal ?? next };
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
    const { terminal, menu } = useOpeners();
    const { machine, journey, retry } = props;
    const { id, power } = machine;
    return (
        <>
            {status.active === true || status.ready === true ? null : (
                <Button press={state.resume} weight="primary">
                    Continue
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
                    {...(status.ready === true ? { weight: 'primary' as const } : {})}
                >
                    Open terminal
                </Button>
            ) : null}
            <button
                aria-haspopup="menu"
                aria-label={`More actions for ${machine.name}`}
                className="btn more"
                onClick={(event) => {
                    menu(id, event.currentTarget);
                }}
                type="button"
            >
                ⋯
            </button>
        </>
    );
}

export function SetupHeader(props: Props): ReactNode {
    const { job, journey, machine, children } = props;
    const { view } = journey;
    const state = useResume(props);
    const status = statusOf(props, state);
    const file = view.machinefiles?.[machine.id];
    if (!job && !state.setup) {
        return (
            <>
                {children}
                {status.active === true || matching(file) ? null : (
                    <button className="lnk" onClick={state.resume} type="button">
                        Continue setup
                    </button>
                )}
            </>
        );
    }
    const { setup } = state;
    const entry = file && view.library.find((one) => one.id === servedOf(file.file));
    return (
        <div className="setup-overview">
            <PageHead
                actions={<Actions props={props} state={state} status={status} />}
                sub={<span role="status">{status.label}</span>}
                tile={<Icon name={entry ? iconOf(entry) : 'cube'} />}
                title={machine.name}
            />
            {setup?.busy === true && setup.at !== undefined ? (
                <SetupLine at={setup.at} part={setup.part} />
            ) : null}
            {children}
        </div>
    );
}
