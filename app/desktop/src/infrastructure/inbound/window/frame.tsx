import type {
    Navigation,
    NavigationEntry,
    NavigationGroup,
    NavigationPlace,
} from '@spwn/core/extension/display';
import { useContext } from 'react';
import type { ReactElement } from 'react';

import { Badge, RowBone } from '../../../../../../ui/components/package/src/index.ts';
import type { EngineLine, Space } from '../../../application/gateway/engine.ts';
import {
    AROUND,
    entered,
    FOOT,
    opened,
    placed,
    spaceOf,
    SPACES,
    switched,
} from '../../../application/navigation/state.ts';
import type { Navigated } from '../../../application/navigation/state.ts';
import { notMade, standing, unended } from '../../../application/operations/state.ts';
import type { Operation } from '../../../application/operations/state.ts';
import { Named, said } from './engine-line.ts';
import { amounted } from './formed.ts';
import { Icon } from './icons.tsx';
import type { Act } from './moves.ts';

const NAMES: Readonly<Record<Space, string>> = { agent: 'Agent', machine: 'Machine', os: 'OS' };

/** The few words said for a state of the engine; the whole sentence is `said`, shown on the page. */
export const SHORT: Readonly<Record<EngineLine['state'], string>> = {
    absent: 'No engine',
    connecting: 'Looking for the engine',
    demo: 'Demo',
    incompatible: 'Engine does not match',
    judging: 'Engine not read yet',
    running: 'Engine running',
    stopped: 'Engine stopped',
    unread: 'Engine not read',
};

/** What a page is under, as the top bar says it: its space, or this Mac for its devices, or Settings. */
export function rooted(open: string): string {
    const space = spaceOf(open);
    if (space !== undefined) {
        return NAMES[space];
    }
    return open === AROUND.devices || open === AROUND.images ? 'This Mac' : 'Settings';
}

/** The switch of the three spaces: three tabs in their order, the space shown pressed, over its dot ground. */
export function Switch({ act, space }: { readonly act: Act; readonly space: Space }): ReactElement {
    return (
        <div className="sw">
            <div className="gr" />
            <div className="sg">
                <i className="thumb" />
                {SPACES.map((to, place) => (
                    <button
                        aria-label={NAMES[to]}
                        aria-pressed={to === space}
                        key={to}
                        onClick={() => {
                            act((state) => switched(state, to));
                        }}
                        title={`${NAMES[to]} (⌘${place + 1})`}
                        type="button"
                    >
                        <span className="nic">
                            <Icon name={`${to}-space`} />
                        </span>
                        <span className="tx">
                            <span className="lb">{NAMES[to]}</span>
                        </span>
                    </button>
                ))}
            </div>
        </div>
    );
}

// invariant: a machine being made is drawn as a skeleton row from its operation, its name and where its make stands,
// invariant: until its make ended, whether the engine lists it yet or not (its target is the id its claim took, so a
// invariant: listed entry of that page is that machine); one whose make ended without it says "Not made: <why>"; it
// invariant: opens its page like any row (LONG-ACTIONS section 5.2).
function Row({
    act,
    current,
    entry,
    making,
    why,
}: {
    readonly act: Act;
    readonly current: boolean;
    readonly entry: NavigationEntry;
    readonly making?: Operation | undefined;
    readonly why?: string | undefined;
}): ReactElement {
    if (making !== undefined) {
        return (
            <button
                aria-current={current ? 'page' : undefined}
                className="ni"
                onClick={() => {
                    act((state) => opened(state, entry.page));
                }}
                title={entry.label}
                type="button"
            >
                <RowBone
                    busy={unended(making)}
                    label={entry.label}
                    said={unended(making) ? `Making · ${standing(making)}` : notMade(making, why)}
                />
            </button>
        );
    }
    return (
        <button
            aria-current={current ? 'page' : undefined}
            className={entry.nested ? 'ni ind' : 'ni'}
            onClick={() => {
                act((state) => opened(state, entry.page));
            }}
            title={entry.label}
            type="button"
        >
            {entry.nested ? (
                <span className="idot" data-colour={entry.mark} />
            ) : (
                <span className="nic">
                    <Icon name={entry.mark} />
                </span>
            )}
            <span className="lb">{entry.label}</span>
            {entry.note === undefined ? undefined : (
                <span className={entry.note.urgent ? 'n urg' : 'n'}>
                    {amounted(entry.note.amount)}
                </span>
            )}
        </button>
    );
}

// invariant: a group that lists nothing says why: the engine has not read it yet, the engine refused it, in the
// invariant: engine's words, or it was read and holds nothing. An unread group is never said to hold none.
function nothing(group: NavigationGroup): string | undefined {
    if (group.unread !== undefined) {
        return group.unread.why === undefined
            ? 'Not read from the engine yet'
            : `Not read: ${group.unread.why}`;
    }
    return group.entries.length === 0 ? 'None listed yet' : undefined;
}

// invariant: the tree of a place starts with the way back to the tree of its space, then says the place: its mark,
// invariant: its name and the state it is in.
function Entered({
    act,
    place,
}: {
    readonly act: Act;
    readonly place: NavigationPlace;
}): ReactElement {
    return (
        <>
            <button
                className="ni"
                onClick={() => {
                    act((state) => opened(state, place.back.page));
                }}
                title={place.back.label}
                type="button"
            >
                <span className="nic">
                    <Icon name="back" />
                </span>
                <span className="lb">{place.back.label}</span>
            </button>
            <div className="mh">
                {place.entry.nested ? (
                    <span className="idot" data-colour={place.entry.mark} />
                ) : (
                    <span className="nic">
                        <Icon name={place.entry.mark} />
                    </span>
                )}
                <b>{place.entry.label}</b>
                {place.badge === undefined ? undefined : (
                    <Badge text={place.badge.text} tone={place.badge.tone} />
                )}
            </div>
        </>
    );
}

/**
 * The tree of the space shown, or of the place the open page is in: its groups, each under its title, the entry
 * the open page is opened by or is under marked.
 */
export function Tree({
    act,
    made,
    navigation,
    state,
    why,
}: {
    readonly act: Act;
    readonly made?: ReadonlyMap<string, Operation>;
    readonly navigation: Navigation<Space>;
    readonly state: Navigated;
    readonly why?: (id: string) => string | undefined;
}): ReactElement {
    const place = placed(navigation, state.page);
    const current = entered(navigation, state.page)?.page;
    return (
        <nav aria-label="Navigation" className="nl">
            {(place?.groups ?? navigation[state.space]).map((group, at) => {
                const none = nothing(group);
                return (
                    <div key={group.title ?? ''}>
                        {place === undefined || at > 0 ? undefined : (
                            <Entered act={act} place={place} />
                        )}
                        {group.title === undefined ? undefined : (
                            <div className="cap">
                                <span>{group.title}</span>
                            </div>
                        )}
                        {group.entries.map((entry) => {
                            const making = made?.get(entry.page);
                            return (
                                <Row
                                    act={act}
                                    current={entry.page === current}
                                    entry={entry}
                                    key={entry.page}
                                    making={making}
                                    why={making === undefined ? undefined : why?.(making.id)}
                                />
                            );
                        })}
                        {none === undefined ? undefined : (
                            <div className="nil" title={none}>
                                {none}
                            </div>
                        )}
                    </div>
                );
            })}
        </nav>
    );
}

// invariant: the button that opens Permissions is read as Settings, of which it is the first page.
function footed(entry: NavigationEntry): string {
    return entry.page === AROUND.settings ? rooted(entry.page) : entry.label;
}

/**
 * The foot of the bar: the state of the engine in a few words, then Devices and Settings, the last marked while
 * something `waits` for the owner there.
 */
export function Foot({
    act,
    line,
    state,
    waits,
}: {
    readonly act: Act;
    readonly line: EngineLine;
    readonly state: Navigated;
    readonly waits: number;
}): ReactElement {
    const app = useContext(Named);
    return (
        <div className="nf">
            <span className="eng" data-engine={line.state} title={said(line, app)}>
                <span className="idot" />
                <span className="lb">{SHORT[line.state]}</span>
            </span>
            {FOOT.map((entry) => (
                <button
                    aria-current={entry.page === state.page ? 'page' : undefined}
                    aria-label={footed(entry)}
                    className="ib"
                    key={entry.page}
                    onClick={() => {
                        act((now) => opened(now, entry.page));
                    }}
                    title={footed(entry)}
                    type="button"
                >
                    <Icon name={entry.mark} />
                    {entry === FOOT.at(-1) && waits > 0 ? <span className="pip" /> : undefined}
                </button>
            ))}
        </div>
    );
}
