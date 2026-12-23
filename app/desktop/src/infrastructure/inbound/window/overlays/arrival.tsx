import { Button } from '@spwn/components/graphite';
import { useEffect, useRef, useState } from 'react';
import type { ReactElement, ReactNode } from 'react';

import type { About } from '../../../../application/fleet/gateway.ts';
import type { LibraryEntry, Machine } from '../../../../application/fleet/model.ts';
import { serviceOf } from '../../../../application/fleet/service.ts';
import { unreadAgain } from '../../../../application/fleet/setup.ts';
import { lookedAgain } from '../../../../application/fleet/stage.ts';
import type { Setup } from '../../../../application/fleet/stage.ts';
import { Can, useAbout } from '../pages/library/offer.tsx';
import { Sign } from '../pages/library/sign.tsx';
import { useOpeners } from '../pages/machine/openers.tsx';
import { Computer, Vitals } from '../parts/computer.tsx';
import { Icon } from '../parts/icons.tsx';
import { usePage } from '../shell/context.tsx';
import { checking, needing } from './next.ts';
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

// invariant: one look at a time. A look asked for meanwhile is taken once, after the one that runs. Once its owner has
// invariant: left the page, a late answer writes nothing: it would bring the page back.
function useAgain(props: Arrived): Again & { readonly leave: () => void } {
    const { begin, fleet } = usePage();
    const [busy, setBusy] = useState(false);
    const [tried, setTried] = useState(false);
    const [lost, setLost] = useState(false);
    const latest = useRef(props);
    const looks = useRef({ left: false, more: false, runs: false });
    useEffect(() => {
        latest.current = props;
    });
    const read = async (): Promise<void> => {
        const { id } = latest.current.machine;
        const old = await unreadAgain(fleet);
        const ran = old
            ? undefined
            : await fleet.run(checking(id), { kind: 'yes' }, undefined, () => undefined);
        if (looks.current.left) {
            return;
        }
        const { setup, step } = latest.current;
        const next = ran && lookedAgain(ran, id, setup);
        setLost(next === undefined);
        setTried(next !== undefined);
        if (next !== undefined) {
            step(next);
        }
    };
    const run = (): void => {
        const { current } = looks;
        current.more = current.runs;
        if (current.runs) {
            return;
        }
        current.runs = true;
        setBusy(true);
        begin(async () => {
            try {
                do {
                    current.more = false;
                    await read();
                } while (current.more && !current.left);
            } finally {
                current.runs = false;
                setBusy(false);
            }
        });
    };
    // invariant: a page opened again with a need on it looks once, for its owner may have seen to it meanwhile.
    const reopened = useRef(props.setup.other === undefined ? undefined : run);
    useEffect(() => {
        reopened.current?.();
    }, []);
    const leave = (): void => {
        const { setup, step } = latest.current;
        looks.current.left = true;
        step({ ...setup, left: true });
    };
    return { busy, leave, lost, run, tried };
}

// value: what else needs its owner on a ready computer, on one line. Its checks are one press away,
// value: and the computer is still ready on the way back.
function Other({
    machine,
    says,
}: {
    readonly machine: string;
    readonly says: string;
}): ReactElement {
    const { open } = usePage();
    return (
        <p className="t3">
            <span role="status">{says}</span>{' '}
            <button
                className="lnk"
                onClick={() => {
                    open({ machine, page: 'machine', tab: 'machinefile' });
                }}
                type="button"
            >
                See the checks
            </button>
        </p>
    );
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

function Rest({
    installed: programs,
    leave,
}: {
    readonly installed: readonly string[];
    readonly leave: () => void;
}): ReactElement {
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
                    <button className="lnk" onClick={leave} type="button">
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

// value: the accounts of a ready computer, the ones its own work needs first; nothing when it has none.
function Accounts({
    about,
    again,
    first,
    machine,
    setup: { signed = [], waits = [] },
    terminal,
}: Pick<Parameters<typeof SignIns>[0], 'again' | 'first' | 'machine' | 'terminal'> & {
    readonly about: About | undefined;
    readonly setup: Setup;
}): null | ReactElement {
    if (waits.length + signed.length === 0) {
        return null;
    }
    return (
        <SignIns
            again={again}
            first={first}
            machine={machine}
            needs={(about?.waits ?? []).map((key) => serviceOf(key))}
            signed={signed}
            terminal={terminal}
            waits={waits}
        />
    );
}

// value: the first minute in a computer: alive, with its first act, what it can do and what waits for the owner.
export function Arrival(props: Arrived): ReactElement {
    const { entry, file, library, machine, more, setup } = props;
    const about = useAbout(file);
    const trial = useSample(machine.id);
    const again = useAgain(props);
    const opener = useOpeners();
    const terminal = (): void => {
        opener.terminal(machine.id);
    };
    const lead = leadOf(about, trial, setup);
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
                        free={lead === 'sample' && (setup.waits ?? []).length > 0}
                        sentence={about?.sample ?? entry?.sentence}
                    />
                }
                title={machine.name}
            />
            {setup.other === undefined ? null : (
                <Other machine={machine.id} says={needing(setup.other, library)} />
            )}
            {trial.ran === undefined ? null : <Sampled ran={trial.ran} />}
            <div className="two-up">
                <div>
                    <Can about={about} library={library} stage="ready" />
                </div>
                <div>
                    <Accounts
                        about={about}
                        again={again}
                        first={lead === 'sign-in'}
                        machine={machine.id}
                        setup={setup}
                        terminal={terminal}
                    />
                </div>
            </div>
            <Rest installed={setup.installed ?? []} leave={again.leave} />
        </>
    );
}
