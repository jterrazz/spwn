import { Button } from '@spwn/components/graphite';
import type { ReactElement } from 'react';

import type { LibraryEntry, Operation } from '../../../../../application/fleet/model.ts';
import { servedOf } from '../../../../../application/fleet/read.ts';
import type { StateWord as Word } from '../../../../../application/fleet/rules.ts';
import { Icon } from '../../parts/icons.tsx';
import type { IconName } from '../../parts/icons.tsx';
import { StateWord } from '../../parts/state.tsx';
import { usePage } from '../../shell/context.tsx';
import type { Differ } from '../../tabs/machinefile/picked.ts';
import type { Acting } from './acting.ts';
import { capital, factsOf, idOf, isRunning, nameOf, primaryOf } from './machine.ts';
import type { Fact, Primary, Seat } from './machine.ts';
import { useOpeners } from './openers.tsx';

// value: the icons a Machinefile may name for its tile; one the parts do not draw is the plain cube.
const TILES: readonly IconName[] = [
    'bug',
    'calc',
    'chart',
    'code',
    'film',
    'headset',
    'host',
    'pen',
    'scale',
    'search',
    'server',
    'servercog',
    'telescope',
    'term',
    'usersearch',
    'wrench',
];

function tileOf(seat: Seat, library: readonly LibraryEntry[]): IconName {
    if (seat.kind === 'device') {
        return 'host';
    }
    const file = servedOf(seat.machine.machinefile);
    const icon = servedOf(library.find((one) => one.id === file)?.icon ?? 'cube');
    return TILES.find((one) => one === icon) ?? 'cube';
}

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
}: {
    readonly acting: Acting;
    readonly busy: boolean;
    readonly place: string;
    readonly primary: Primary;
}): ReactElement {
    const openers = useOpeners();
    return (
        <Button
            disabled={
                busy ||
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
            weight="primary"
        >
            {` ${primary.label}`}
        </Button>
    );
}

function Verbs({
    acting,
    differ,
    operation,
    seat,
    state,
}: {
    readonly acting: Acting;
    readonly differ: Differ;
    readonly operation: Operation | undefined;
    readonly seat: Seat;
    readonly state: Word;
}): ReactElement {
    const openers = useOpeners();
    const id = idOf(seat);
    const primary = primaryOf(seat, state, differ, operation);
    const busy = operation !== undefined && seat.kind === 'machine';
    const away = state.key === 'away';
    return (
        <div className="acts">
            {primary === undefined ? null : (
                <PrimaryVerb acting={acting} busy={busy} place={id} primary={primary} />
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

export function Head({
    acting,
    differ,
    library,
    operation,
    seat,
    state,
}: {
    readonly acting: Acting;
    readonly differ: Differ;
    readonly library: readonly LibraryEntry[];
    readonly operation: Operation | undefined;
    readonly seat: Seat;
    readonly state: Word;
}): ReactElement {
    const facts = factsOf(seat, state, library);
    return (
        <header className="mh">
            <div className="ph">
                <span className="htile">
                    <Icon name={tileOf(seat, library)} />
                </span>
                <div style={{ minWidth: 0 }}>
                    <div className="nm">
                        <h1>{nameOf(seat)}</h1>
                        <StateWord normal={state.silent} tone={state.tone} word={state.label} />
                    </div>
                    <div className="facts">
                        {facts.map((fact) => (
                            <FactOf
                                fact={fact}
                                key={fact.kind === 'text' ? fact.text : fact.label}
                            />
                        ))}
                    </div>
                    {state.sub === undefined ? null : (
                        <div className="away2">{capital(state.sub)}</div>
                    )}
                </div>
                <Verbs
                    acting={acting}
                    differ={differ}
                    operation={operation}
                    seat={seat}
                    state={state}
                />
            </div>
        </header>
    );
}
