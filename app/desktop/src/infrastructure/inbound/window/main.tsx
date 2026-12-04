import type {
    Navigation,
    NavigationEntry,
    NavigationPlace,
    PageRead,
} from '@spwn/core/extension/display';
import { memo, useMemo } from 'react';
import type { ReactElement } from 'react';

import { Badge } from '../../../../../../ui/components/package/src/index.ts';
import type { EngineLine, Space } from '../../../application/gateway/engine.ts';
import {
    back,
    entered,
    forward,
    headedAs,
    opened,
    placed,
} from '../../../application/navigation/state.ts';
import type { Navigated } from '../../../application/navigation/state.ts';
import { showing, unanswering } from '../../../application/page/state.ts';
import type { Shown } from '../../../application/page/state.ts';
import { Acts, Scope, Tabbed } from './cells.tsx';
import type { Hands } from './cells.tsx';
import type { Told } from './desk.ts';
import { said } from './engine-line.ts';
import { rooted, SHORT } from './frame.tsx';
import { Icon } from './icons.tsx';
import type { Act } from './moves.ts';
import { Finding, Waiting } from './over.tsx';
import { Read, saying } from './page.tsx';

function Step({
    none,
    title,
    walk,
    way,
}: {
    readonly none: boolean;
    readonly title: string;
    readonly walk: () => void;
    readonly way: 'back' | 'forward';
}): ReactElement {
    return (
        <button
            aria-label={title}
            className="ib"
            disabled={none}
            onClick={walk}
            title={title}
            type="button"
        >
            <Icon name={way} />
        </button>
    );
}

// invariant: the page open is said under its space, then under the Mac or the machine it is a page of, when it is
// invariant: one and not its first: that name leads back to its first page.
// invariant: a page the tree does not list is said not found while the engine answers, and not read while no engine
// invariant: does: nothing was listed, so nothing is said gone (plan amendment 135, N7).
function Crumb({
    act,
    line,
    navigation,
    picked,
    state,
}: {
    readonly act: Act;
    readonly line: EngineLine | undefined;
    readonly navigation: Navigation<Space>;
    readonly picked: PageRead | undefined;
    readonly state: Navigated;
}): ReactElement {
    const place = placed(navigation, state.page);
    const home = place === undefined || place.entry.page === state.page ? undefined : place.entry;
    return (
        <div className="crumb">
            <span>{rooted(state.page)}</span>
            <Icon name="forward" />
            {home === undefined ? undefined : (
                <button
                    onClick={() => {
                        act((now) => opened(now, home.page));
                    }}
                    type="button"
                >
                    {home.label}
                </button>
            )}
            {home === undefined ? undefined : <Icon name="forward" />}
            <b>
                {headedAs(entered(navigation, state.page), state.page, picked)?.label ??
                    (line !== undefined && unanswering(line) ? 'Not read' : 'Not found')}
            </b>
        </div>
    );
}

/**
 * The top bar: back and forward, where the open page is, under the `line` of the engine, Find, open at first when
 * something is `sought`, and the inbox.
 */
export function Top({
    act,
    line,
    navigation,
    picked,
    sought,
    state,
}: {
    readonly act: Act;
    readonly line?: EngineLine | undefined;
    readonly navigation: Navigation<Space>;
    readonly picked?: PageRead | undefined;
    readonly sought?: string | undefined;
    readonly state: Navigated;
}): ReactElement {
    return (
        <div className="bar" data-tauri-drag-region>
            <Step
                none={state.past.length === 0}
                title="Back (⌘[)"
                walk={() => {
                    act(back);
                }}
                way="back"
            />
            <Step
                none={state.ahead.length === 0}
                title="Forward (⌘])"
                walk={() => {
                    act(forward);
                }}
                way="forward"
            />
            <Crumb act={act} line={line} navigation={navigation} picked={picked} state={state} />
            <Finding act={act} navigation={navigation} seeking={sought} />
            <Waiting act={act} navigation={navigation} />
        </div>
    );
}

function Notice({ line }: { readonly line: EngineLine }): ReactElement | undefined {
    if (line.state === 'running' || line.state === 'demo') {
        return undefined;
    }
    return (
        <div className="nb" data-engine={line.state}>
            <span className="idot" />
            <div>
                <b>{SHORT[line.state]}</b>
                <span>{said(line)}</span>
            </div>
        </div>
    );
}

function Tile({ entry }: { readonly entry: NavigationEntry }): ReactElement {
    return entry.nested ? (
        <span className="tile dot" data-colour={entry.mark} />
    ) : (
        <span className="tile">
            <Icon name={entry.mark} />
        </span>
    );
}

function Opened({
    entry,
    hands,
    shown,
}: {
    readonly entry: NavigationEntry | undefined;
    readonly hands: Hands;
    readonly shown: Shown;
}): ReactElement {
    if (entry === undefined && shown.state === 'lost') {
        return (
            <div className="empty">
                <span className="tile">
                    <Icon name="grid" />
                </span>
                <b>No engine to read it</b>
                <span>This page is read once Spwn Next&apos;s engine answers.</span>
            </div>
        );
    }
    if (entry === undefined) {
        return (
            <div className="empty">
                <span className="tile">
                    <Icon name="grid" />
                </span>
                <b>Nothing opens this page any more</b>
                <span>What it showed is not listed by the engine now.</span>
            </div>
        );
    }
    if (shown.state !== 'unbuilt') {
        return <Read entry={entry} hands={hands} shown={shown} />;
    }
    return (
        <div className="empty">
            <Tile entry={entry} />
            <b>{entry.label} is not built yet</b>
            <span>
                This page comes with a later build of Spwn Next. Nothing is shown in its place.
            </span>
        </div>
    );
}

// invariant: the body of a page is where a page mounts. It is drawn again only when its entry or the state it is
// invariant: shown in changes, and it is one element per open page, so what is mounted there is replaced when the
// invariant: page changes and outlives every line the engine says. A page the engine gives a document for is drawn
// invariant: from it; any other says it is not built yet under its own name; one nothing opens any more says that,
// invariant: and one the tree does not list while no engine answers says no engine reads it (N7).
const Body = memo(Opened);

// invariant: a page of a Mac or a machine is headed by that Mac or machine, with its state, whichever of its pages
// invariant: is open; any other page is headed by its own entry.
function Headed({
    entry,
    hands,
    place,
    shown,
    space,
}: {
    readonly entry: NavigationEntry | undefined;
    readonly hands: Hands;
    readonly place: NavigationPlace | undefined;
    readonly shown: Shown;
    readonly space: string;
}): ReactElement | undefined {
    const headed = place?.entry ?? entry;
    if (headed === undefined) {
        return undefined;
    }
    return (
        <div className="ph">
            <Tile entry={headed} />
            <div>
                <h3>
                    {headed.label}
                    {place?.badge === undefined ? undefined : (
                        <Badge text={place.badge.text} tone={place.badge.tone} />
                    )}
                </h3>
                <p>{saying(space, shown)}</p>
            </div>
            {'document' in shown && shown.document !== undefined ? (
                <Acts document={shown.document} hands={hands} />
            ) : undefined}
        </div>
    );
}

/**
 * The page: its head, what the engine says when it does not run, and its body, in the state the line of the engine
 * and what it answered for the page put it in. Over a document drawn as read, the engine is not said again: the
 * sentence of the document is the engine's own, and one fact is said once.
 */
export function Page({
    hands,
    line,
    navigation,
    read,
    state,
    told,
}: {
    readonly hands: Hands;
    readonly line: EngineLine;
    readonly navigation: Navigation<Space>;
    readonly read: PageRead;
    readonly state: Navigated;
    readonly told: Told;
}): ReactElement {
    const entry = headedAs(entered(navigation, state.page), state.page, read);
    const page = useMemo(() => showing(line, read), [line, read]);
    const document = 'document' in page ? page.document : undefined;
    return (
        <div className="page">
            {page.state === 'loading' ? undefined : (
                <Headed
                    entry={entry}
                    hands={hands}
                    place={placed(navigation, state.page)}
                    shown={page}
                    space={rooted(state.page)}
                />
            )}
            {document === undefined ? undefined : <Scope document={document} hands={hands} />}
            {document === undefined || page.state !== 'drawn' ? undefined : (
                <Tabbed document={document} hands={hands} />
            )}
            {page.state === 'drawn' || page.state === 'loading' ? undefined : (
                <Notice line={line} />
            )}
            <Body entry={entry} hands={hands} key={state.page} shown={page} />
            <span className="told" data-state={told.state} role="status">
                {told.says}
            </span>
        </div>
    );
}
