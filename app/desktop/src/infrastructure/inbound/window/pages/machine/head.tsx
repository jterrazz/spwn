import { Button } from '@spwn/components/graphite';
import { useContext } from 'react';
import type { ReactElement } from 'react';

import type { LibraryEntry, Operation } from '../../../../../application/fleet/model.ts';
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
import type { Acting } from './acting.ts';
import { factsOf, idOf, isRunning, nameOf, primaryOf } from './machine.ts';
import type { Fact, Primary, Seat } from './machine.ts';
import { useOpeners } from './openers.tsx';

function FactOf({ fact }: { readonly fact: Fact }): ReactElement {
    const { open } = usePage();
    if (fact.kind === 'text') {
        return <span>{fact.text}</span>;
    }
    const link = (
        <button
            className="lnk"
            onClick={() => {
                open(fact.route);
            }}
            type="button"
        >
            {fact.label}
        </button>
    );
    return fact.kind === 'on' ? <span>on {link}</span> : link;
}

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
                    press={() => {
                        openers.terminal(id);
                    }}
                >
                    {' Open terminal'}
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

export function Head({
    acting,
    asks,
    differ,
    library,
    operation,
    seat,
    state,
}: {
    readonly acting: Acting;
    // value: why this place asks for someone, none when it does not.
    readonly asks: string | undefined;
    readonly differ: Differ;
    readonly library: readonly LibraryEntry[];
    readonly operation: Operation | undefined;
    readonly seat: Seat;
    readonly state: Word;
}): ReactElement {
    useLooked([seat.device]);
    const facts = factsOf(seat, state, library);
    const tried = useContext(TriesGiven)[seat.device.id];
    return (
        <header className="mh">
            <div className="ph">
                <span className="htile">
                    <Icon
                        name={seat.kind === 'device' ? 'host' : machineIcon(seat.machine, library)}
                    />
                </span>
                <div style={{ minWidth: 0 }}>
                    <div className="nm">
                        <h1>{nameOf(seat)}</h1>
                        <Said asks={asks} state={state} />
                    </div>
                    <div className="facts">
                        {facts.map((fact) => (
                            <FactOf
                                fact={fact}
                                key={fact.kind === 'text' ? fact.text : fact.label}
                            />
                        ))}
                    </div>
                    <p>
                        <Dated />
                    </p>
                    <Next device={seat.device.name} state={state} tried={tried} />
                </div>
                <Verbs
                    acting={acting}
                    differ={differ}
                    operation={operation}
                    seat={seat}
                    state={state}
                    trying={state.key === 'away' && tried?.trying === true}
                />
            </div>
        </header>
    );
}
