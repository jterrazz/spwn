import { Button } from '@spwn/components/graphite';
import { useContext } from 'react';
import type { ReactElement } from 'react';

import type { LibraryEntry, Operation } from '../../../../../application/fleet/model.ts';
import { servedOf } from '../../../../../application/fleet/read.ts';
import { askingTone } from '../../../../../application/fleet/rules.ts';
import type { StateWord as Word } from '../../../../../application/fleet/rules.ts';
import { capital, stamp } from '../../../../../application/fleet/said.ts';
import { Dated } from '../../parts/dated.tsx';
import { Icon } from '../../parts/icons.tsx';
import { useLooked } from '../../parts/looked.ts';
import { machineIcon } from '../../parts/machine-icon.ts';
import { StateWord } from '../../parts/state.tsx';
import { TriesGiven } from '../../parts/tries.ts';
import type { Tried } from '../../parts/tries.ts';
import { usePage } from '../../shell/context.tsx';
import type { Differ } from '../../tabs/machinefile/picked.ts';
import { Computer, Mini } from '../../ui/computer.tsx';
import { MachinePicker } from '../../ui/machine.tsx';
import type { Acting } from './acting.ts';
import { factsOf, idOf, isRunning, nameOf, primaryOf } from './machine.ts';
import type { Fact, Primary, Seat } from './machine.ts';
import { useOpeners } from './openers.tsx';
import { FactOf, Specifications } from './specifications.tsx';

function PrimaryVerb({
    acting,
    busy,
    place,
    primary,
    trying,
}: {
    readonly acting: Acting;
    readonly busy: boolean;
    readonly place: string;
    readonly primary: Primary;
    readonly trying: boolean;
}): ReactElement {
    const openers = useOpeners();
    return (
        <Button
            disabled={
                busy ||
                trying ||
                (primary.kind === 'act' && (primary.none === true || acting.closed(primary.call)))
            }
            {...(primary.icon === undefined ? {} : { icon: <Icon name={primary.icon} /> })}
            press={() => {
                if (primary.kind === 'spawn') {
                    openers.spawn(place);
                } else {
                    acting.run(primary.call);
                }
            }}
            weight={trying ? 'secondary' : 'primary'}
        >
            {trying ? ' Trying…' : ` ${primary.label}`}
        </Button>
    );
}

function Verbs({
    acting,
    differ,
    operation,
    seat,
    state,
    trying,
}: {
    readonly acting: Acting;
    readonly differ: Differ;
    readonly operation: Operation | undefined;
    readonly seat: Seat;
    readonly state: Word;
    readonly trying: boolean;
}): ReactElement {
    const openers = useOpeners();
    const id = idOf(seat);
    const primary = primaryOf(seat, state, differ, operation);
    const busy = seat.kind === 'machine' && (operation ?? seat.machine.doing) !== undefined;
    const away = state.key === 'away';
    return (
        <div className="acts">
            {primary === undefined ? null : (
                <PrimaryVerb
                    acting={acting}
                    busy={busy}
                    place={id}
                    primary={primary}
                    trying={trying}
                />
            )}
            {away ? null : (
                <Button
                    disabled={!isRunning(seat) || state.key === 'silent'}
                    icon={<Icon name="term" />}
                    label="Open terminal"
                    press={() => {
                        openers.terminal(id);
                    }}
                >
                    <span className="terminal-action">Open terminal</span>
                </Button>
            )}
            <button
                aria-haspopup="menu"
                aria-label={`More actions for ${nameOf(seat)}`}
                className="btn more"
                onClick={(event) => {
                    openers.menu(id, event.currentTarget);
                }}
                title="More actions"
                type="button"
            >
                ⋯
            </button>
        </div>
    );
}

// value: what to do about a place, and when its Mac was last tried in vain.
// invariant: no answer is said here alone, and to who listens, in place of what the title already says.
function Next({
    device,
    state,
    tried,
}: {
    readonly device: string;
    readonly state: Word;
    readonly tried: Tried | undefined;
}): null | ReactElement {
    const { clock } = usePage();
    if (state.sub === undefined) {
        return null;
    }
    const at =
        state.key === 'away' && tried?.failed !== undefined
            ? stamp(tried.failed, clock())
            : undefined;
    if (at !== undefined && tried?.unanswered === true) {
        return (
            <div className="away2" key="unanswered" role="alert">
                {`No answer at ${at}. Check that ${device} is on, awake and connected to the network, with Spwn open.`}
            </div>
        );
    }
    return (
        <div className="away2" key="next">
            {`${capital(state.sub)}${at === undefined ? '' : ` Last tried ${at}.`}`}
        </div>
    );
}

function Said({
    asks,
    state,
}: {
    readonly asks: string | undefined;
    readonly state: Word;
}): ReactElement {
    const tone = askingTone(state, asks !== undefined);
    return (
        <StateWord
            normal={state.silent}
            tone={tone}
            why={tone === 'warn' ? asks : undefined}
            word={state.label}
        />
    );
}

type Heading = {
    readonly acting: Acting;
    // value: why this place asks for someone, none when it does not.
    readonly asks: string | undefined;
    readonly differ: Differ;
    readonly library: readonly LibraryEntry[];
    readonly operation: Operation | undefined;
    readonly seat: Seat;
    readonly state: Word;
};
function Identity({ seat, asks, state, library }: Heading) {
    const { open } = usePage();
    const host = seat.kind === 'device';
    const guests = servedOf(seat.device.machines);

    const facts = factsOf(seat, state, library).flatMap<Fact>((fact) =>
        fact.kind === 'text' ? fact.text.split(' · ').map((text) => ({ ...fact, text })) : [fact],
    );

    const selectMachine = (machine: string) => {
        open({ page: 'machine', machine, tab: 'overview' });
    };
    const tried = useContext(TriesGiven)[seat.device.id];
    return (
        <div className="identity" style={{ minWidth: 0 }}>
            <small className="scope-label">
                {host ? (seat.device.local ? 'Local device' : 'Remote device') : 'Guest machine'}
            </small>
            <div className="nm">
                <h1>{nameOf(seat)}</h1>
                <MachinePicker
                    guests={guests ?? []}
                    host={seat.device}
                    icon={<Icon name="down" />}
                    onSelect={selectMachine}
                    selected={idOf(seat)}
                />
                <Said asks={asks} state={state} />
            </div>
            <div className="facts">
                {facts.map((fact) => (
                    <FactOf fact={fact} key={fact.kind === 'text' ? fact.text : fact.label} />
                ))}
            </div>

            <Specifications facts={facts} seat={seat} />
            {host && guests && seat.device.reach === 'ok' && (
                <button
                    className="hero-guests"
                    onClick={() => {
                        open({ page: 'machine', machine: seat.device.id, tab: 'machines' });
                    }}
                    type="button"
                >
                    {guests.length} {guests.length === 1 ? 'guest' : 'guests'} ·{' '}
                    {guests.filter((g) => g.power === 'running').length} running{' '}
                    <Icon name="chev" />
                </button>
            )}
            <p>
                <Dated />
            </p>
            <Next device={seat.device.name} state={state} tried={tried} />
        </div>
    );
}
export function Head(props: Heading): ReactElement {
    const { acting, differ, library, operation, seat, state } = props;
    useLooked([seat.device]);
    const { open } = usePage();
    const host = seat.kind === 'device';

    const mac = seat.kind === 'machine' && servedOf(seat.machine.system) === 'macos';

    const tried = useContext(TriesGiven)[seat.device.id];
    return (
        <header className="mh" data-kind={seat.kind}>
            <div className="ph">
                <span className="htile">
                    <Mini host={host} mac={mac} />
                    <Icon
                        name={seat.kind === 'device' ? 'host' : machineIcon(seat.machine, library)}
                    />
                </span>

                <Identity {...props} />
                <Verbs
                    acting={acting}
                    differ={differ}
                    operation={operation}
                    seat={seat}
                    state={state}
                    trying={state.key === 'away' && tried?.trying === true}
                />
                <button
                    aria-label="Inspect Machinefile"
                    className="header-model"
                    onClick={() => {
                        open({ page: 'machine', machine: idOf(seat), tab: 'machinefile' });
                    }}
                    type="button"
                >
                    <Computer
                        active={
                            isRunning(seat) && seat.device.reach === 'ok' && state.key !== 'silent'
                        }
                        host={host}
                        mac={mac}
                    />
                </button>
            </div>
        </header>
    );
}
