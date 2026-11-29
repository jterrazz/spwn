import { memo } from 'react';
import type { ReactElement } from 'react';

import type {
    EngineLine,
    Navigation,
    NavigationEntry,
} from '../../../application/gateway/engine.ts';
import { back, entered, forward } from '../../../application/navigation/state.ts';
import type { Navigated } from '../../../application/navigation/state.ts';
import { said } from './engine-line.ts';
import { rooted, SHORT } from './frame.tsx';
import { Icon } from './icons.tsx';
import type { Act } from './moves.ts';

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

/** The top bar: back and forward, where the open page is, Find and the inbox, which this build does not open. */
export function Top({
    act,
    navigation,
    state,
}: {
    readonly act: Act;
    readonly navigation: Navigation;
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
            <div className="crumb">
                <span>{rooted(state.page)}</span>
                <Icon name="forward" />
                <b>{entered(navigation, state.page)?.label ?? 'Not found'}</b>
            </div>
            <button
                aria-disabled="true"
                className="find"
                title="Find is not built yet"
                type="button"
            >
                <Icon name="find" />
                <span>Find</span>
                <kbd>⌘K</kbd>
            </button>
            <button
                aria-disabled="true"
                aria-label="Inbox"
                className="ib"
                title="The inbox is not built yet"
                type="button"
            >
                <Icon name="inbox" />
            </button>
        </div>
    );
}

function Notice({ line }: { readonly line: EngineLine }): ReactElement | undefined {
    if (line.state === 'running') {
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

function Unbuilt({ entry }: { readonly entry: NavigationEntry | undefined }): ReactElement {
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

// invariant: the body of a page is where a page of a later lot mounts. It is drawn again only when its entry
// invariant: changes, and it is one element per open page, so what is mounted there outlives every line the engine
// invariant: says. Until a page is built it says so under its own name; a page nothing opens any more says that.
const Body = memo(Unbuilt);

/** The page: its head, what the engine says when it does not run, and its body. */
export function Page({
    line,
    navigation,
    state,
}: {
    readonly line: EngineLine;
    readonly navigation: Navigation;
    readonly state: Navigated;
}): ReactElement {
    const entry = entered(navigation, state.page);
    return (
        <div className="page">
            {entry === undefined ? undefined : (
                <div className="ph">
                    <Tile entry={entry} />
                    <div>
                        <h3>{entry.label}</h3>
                        <p>{rooted(state.page)} · not built yet</p>
                    </div>
                </div>
            )}
            <Notice line={line} />
            <Body entry={entry} key={state.page} />
        </div>
    );
}
