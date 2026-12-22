import { Button } from '@spwn/components/graphite';
import { useState } from 'react';
import type { ReactElement, ReactNode } from 'react';

import type { About } from '../../../../application/fleet/gateway.ts';
import type { LibraryEntry, Machine } from '../../../../application/fleet/model.ts';
import { serviceOf } from '../../../../application/fleet/service.ts';
import { unreadAgain } from '../../../../application/fleet/setup.ts';
import { checkedSetup } from '../../../../application/fleet/stage.ts';
import type { Setup } from '../../../../application/fleet/stage.ts';
import { Can, useAbout } from '../pages/library/offer.tsx';
import { Sign } from '../pages/library/sign.tsx';
import { useOpeners } from '../pages/machine/openers.tsx';
import { Computer, Vitals } from '../parts/computer.tsx';
import { Icon } from '../parts/icons.tsx';
import { usePage } from '../shell/context.tsx';
import { checking } from './next.ts';
import { Sampled, useSample } from './sample.tsx';
import type { Trial } from './sample.tsx';
import { SignIns } from './signins.tsx';
import type { Again } from './signins.tsx';

export type Arrived = {
    readonly entry: LibraryEntry | undefined;
    readonly file: string | undefined;
    readonly library: readonly LibraryEntry[];
    readonly machine: Machine;
    readonly more: ReactNode;
    readonly setup: Setup;
    readonly step: (value: Setup) => void;
};

function useAgain({ machine, setup, step }: Arrived): Again {
    const { begin, fleet } = usePage();
    const [busy, setBusy] = useState(false);
    const [tried, setTried] = useState(false);
    const [lost, setLost] = useState(false);
    const read = async (): Promise<void> => {
        const old = await unreadAgain(fleet);
        const ran = old
            ? undefined
            : await fleet.run(checking(machine.id), { kind: 'yes' }, undefined, () => undefined);
        const next = ran && checkedSetup(ran, machine.id, setup);
        setLost(ran?.kind !== 'done');
        setTried(next?.ready === true);
        if (next?.ready === true || ran?.kind === 'done') {
            step(next ?? setup);
        }
    };
    const run = (): void => {
        setBusy(true);
        begin(async () => {
            try {
                await read();
            } finally {
                setBusy(false);
            }
        });
    };
    return { busy, lost, run, tried };
}

// invariant: one act leads. The sample first, for it needs no account; then the sign-in; the terminal when neither.
function leadOf(about: About | undefined, trial: Trial, setup: Setup) {
    if (about?.sample !== undefined && trial.run !== undefined && trial.ran === undefined) {
        return 'sample';
    }
    return (setup.waits ?? []).length > 0 ? 'sign-in' : 'terminal';
}

function Acts({
    lead,
    more,
    offered,
    terminal,
    trial,
}: {
    readonly lead: ReturnType<typeof leadOf>;
    readonly more: ReactNode;
    readonly offered: boolean;
    readonly terminal: () => void;
    readonly trial: Trial;
}): ReactElement {
    const { busy, ran, run } = trial;
    return (
        <>
            {offered && run !== undefined ? (
                <Button
                    disabled={busy}
                    icon={<Icon name="play" />}
                    press={run}
                    weight={lead === 'sample' ? 'primary' : 'secondary'}
                >
                    {busy ? 'Working' : ran === undefined ? 'See it work' : 'Run it again'}
                </Button>
            ) : null}
            <Button
                icon={<Icon name="term" />}
                press={terminal}
                weight={lead === 'terminal' ? 'primary' : 'secondary'}
            >
                Open terminal
            </Button>
            {more}
        </>
    );
}

function Rest({ setup, step }: Pick<Arrived, 'setup' | 'step'>): ReactElement {
    const programs = setup.installed ?? [];
    return (
        <details className="quiet">
            <summary>
                <Icon name="chev" />
                Programs and details
            </summary>
            <dl className="kv">
                {programs.length === 0 ? null : (
                    <>
                        <dt>Installed</dt>
                        <dd>{programs.join(', ')}</dd>
                    </>
                )}
                <dt>Everything else</dt>
                <dd>
                    <button
                        className="lnk"
                        onClick={() => {
                            step({ ...setup, left: true });
                        }}
                        type="button"
                    >
                        Open its full page
                    </button>
                </dd>
            </dl>
        </details>
    );
}

// value: that the computer is ready, and what it can do first: `free` while that needs no account and others wait.
function Ready({
    free,
    sentence,
}: {
    readonly free: boolean;
    readonly sentence: string | undefined;
}): ReactElement {
    return (
        <>
            <span role="status">Ready.</span> {sentence}
            {free ? ' No account needed.' : null}
        </>
    );
}

// value: the first minute in a computer: alive, with its first act, what it can do and what waits for the owner.
export function Arrival(props: Arrived): ReactElement {
    const { entry, file, library, machine, more, setup, step } = props;
    const about = useAbout(file);
    const trial = useSample(machine.id);
    const again = useAgain(props);
    const opener = useOpeners();
    const terminal = (): void => {
        opener.terminal(machine.id);
    };
    const lead = leadOf(about, trial, setup);
    const { signed = [], waits = [] } = setup;
    return (
        <>
            <Computer
                actions={
                    <Acts
                        lead={lead}
                        more={more}
                        offered={about?.sample !== undefined}
                        terminal={terminal}
                        trial={trial}
                    />
                }
                aside={<Vitals id={machine.id} />}
                life="live"
                mark={<Sign entry={entry} />}
                says={
                    <Ready
                        free={lead === 'sample' && waits.length > 0}
                        sentence={about?.sample ?? entry?.sentence}
                    />
                }
                title={machine.name}
            />
            {trial.ran === undefined ? null : <Sampled ran={trial.ran} />}
            <div className="two-up">
                <div>
                    <Can about={about} library={library} stage="ready" />
                </div>
                <div>
                    {waits.length + signed.length === 0 ? null : (
                        <SignIns
                            again={again}
                            first={lead === 'sign-in'}
                            machine={machine.id}
                            needs={(about?.waits ?? []).map((key) => serviceOf(key))}
                            signed={signed}
                            terminal={terminal}
                            waits={waits}
                        />
                    )}
                </div>
            </div>
            <Rest setup={setup} step={step} />
        </>
    );
}
