import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';

import type { Act, Ask } from '../../../../application/fleet/acts.ts';
import type { Fleet, Ran } from '../../../../application/fleet/gateway.ts';
import type { Call, Machine } from '../../../../application/fleet/model.ts';
import type { Attempt } from '../../../../application/fleet/read.ts';
import { reviewed } from '../../../../application/fleet/reviewed.ts';
import { unreadAgain } from '../../../../application/fleet/setup.ts';
import {
    awaiting,
    checkedSetup,
    failedSetup,
    preparing,
    STAGES,
} from '../../../../application/fleet/stage.ts';
import type { Setup } from '../../../../application/fleet/stage.ts';
import type { View } from '../../../../application/fleet/viewed.ts';
import { useAttempt } from '../parts/review.ts';
import { usePage } from '../shell/context.tsx';
import type { PageContext } from '../shell/context.tsx';
import type { Creation, Journey } from './journey.tsx';
import { applying, checking, installed, nextStep } from './next.ts';
import type { Spawn } from './spawning.ts';

export type Resumed = {
    readonly children: ReactNode;
    readonly job?: Creation;
    readonly journey: Journey;
    readonly machine: Machine;
    readonly retry?: Spawn | undefined;
};

const doing: Readonly<Record<string, Setup>> = {
    'machines.start': { label: 'Starting', busy: true, at: STAGES.start },
    'machinefile.apply': { label: 'Installing', busy: true, at: STAGES.install },
    'checks.run': { label: 'Checking', busy: true, at: STAGES.check },
};

function after(ran: Ran, call: Call, id: string): Setup {
    if (ran.kind === 'refused') {
        return failedSetup(call.name, ran);
    }
    if (call.name === 'checks.run') {
        return checkedSetup(ran, id);
    }
    return call.name === 'machines.start'
        ? { label: awaiting, review: true }
        : { label: installed, check: true };
}

type Stepping = Pick<PageContext, 'ask' | 'fleet'> & {
    readonly name: string;
    readonly setup: Setup | undefined;
    readonly alive: () => boolean;
    readonly follows: boolean;
    readonly id: string;
    readonly label: string;
    readonly step: (value: Setup) => void;
    readonly view: View;
};

async function listed(
    attempt: Attempt,
    { fleet, step }: Pick<Stepping, 'fleet' | 'step'>,
): Promise<boolean> {
    const old = await unreadAgain(fleet);
    if (attempt.signal.aborted) {
        return false;
    }
    if (old) {
        step(old);
    }
    return !old;
}

// invariant: the page of a setup says itself what a review waits for, then is as it was. Only what an installation left
// invariant: undone is called the rest.
async function questioned(
    call: Call,
    attempt: Attempt,
    { fleet, name, setup, step, view }: Stepping,
): Promise<Act | undefined> {
    if (setup === undefined) {
        return await reviewed(call, view, fleet, attempt);
    }
    let came = false;
    const coming = (list: string): void => {
        came = true;
        step({ ...preparing, doing: list });
    };
    try {
        const act = await reviewed(call, view, fleet, { ...attempt, coming });
        return act && setup.failed?.act === 'machinefile.apply'
            ? { ...act, title: `Install the rest on ${name}?` }
            : act;
    } finally {
        if (came) {
            step(setup);
        }
    }
}

async function advance(
    call: Call,
    attempt: Attempt,
    stepping: Stepping,
): Promise<Call | undefined> {
    const { alive, ask, fleet, follows, id, label, step } = stepping;
    if (!(await listed(attempt, { fleet, step }))) {
        return;
    }
    const act = await questioned(call, attempt, stepping);
    if (attempt.signal.aborted) {
        return;
    }
    if (!act) {
        step({ label: 'Nothing to install · Checks remain', check: true });
        return checking(id);
    }
    const answer = await ask(act);
    if (!answer || !(await listed(attempt, { fleet, step })) || !alive()) {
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

// invariant: a computer the press just made stays in that press until its setup takes it.
const held = (job: Creation | undefined): Setup | undefined =>
    job?.approved === true && job.done !== true ? doing['machines.start'] : undefined;

// invariant: while the list is not read again, its own notice says why and holds the one button.
const isWaiting = (fleet: Fleet, id: string, setup: Setup | undefined): boolean =>
    setup?.old === true &&
    fleet.held?.({ inputs: checking(id).inputs, name: 'checks.run' }) === true;

// invariant: a question about a computer that runs leaves with it: once it is stopped, none is opened and the open one
// invariant: goes. The question of its start is the one asked while it rests.
function useAsk(ask: Ask, { power }: Machine, shown: Journey['shown']): Ask {
    const rests = useRef(false);
    const open = useRef(false);
    useEffect(() => {
        rests.current = power === 'stopped';
        if (rests.current && open.current) {
            shown(null);
        }
    }, [power, shown]);
    return async (act) => {
        if (act.call.name === 'machines.start') {
            rests.current = false;
            return await ask(act);
        }
        if (rests.current) {
            return;
        }
        open.current = true;
        try {
            return await ask(act);
        } finally {
            open.current = false;
        }
    };
}

export function useResume({ job, journey, machine }: Resumed) {
    const { ask: asks, begin, fleet } = usePage();
    const { start } = useAttempt();
    const [busy, setBusy] = useState(false);
    const [local, setLocal] = useState<Setup>();
    const { view, shown, record } = journey;
    const ask = useAsk(asks, machine, shown);
    const { id } = machine;
    const setup = job?.setup ?? held(job) ?? local;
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
        name: machine.name,
        setup,
        step,
        view,
    };
    // invariant: Continue carries no approval. Each step is asked again, and one declined, refused or unread ends it.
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
    return { busy, next: next.label, resume, setup, step, waits: isWaiting(fleet, id, setup) };
}
