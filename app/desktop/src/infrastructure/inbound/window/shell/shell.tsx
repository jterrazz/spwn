import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ReactElement, RefObject } from 'react';

import type { Ask } from '../../../../application/fleet/acts.ts';
import type { Fleet } from '../../../../application/fleet/gateway.ts';
import type { Shell as App } from '../../../../application/gateway/shell.ts';
import { working } from '../../../../application/gateway/work.ts';
import type { Work } from '../../../../application/gateway/work.ts';
import { HOME, path, tabOf } from '../../../../application/routes/route.ts';
import type { Route } from '../../../../application/routes/route.ts';
import { useAddress } from './address.ts';
import type { Addressed } from './address.ts';
import { announcing } from './ask.tsx';
import { PageGiven } from './context.tsx';
import type { Announce, PageContext } from './context.tsx';
import { phone, useDrawer } from './drawer.ts';
import type { Drawer } from './drawer.ts';
import { useKeys } from './keys.ts';
import { pageOf, tabsOf } from './modules.ts';
import type { PageModule, TabModule } from './modules.ts';
import { Sidebar } from './sidebar.tsx';
import type { Soon } from './space.tsx';
import { Top } from './top.tsx';
import { deviceOf } from './view.ts';
import type { ShellView } from './view.ts';
import { useVoice } from './voice.ts';
import type { Voice } from './voice.ts';

import sheet from './shell.css?inline';

// value: where a route no page draws sends the owner: the Command post.
const COMMAND_POST = `#/${path(HOME)}`;

// invariant: every sheet of the window is hoisted to the head, none drawn in the page column. A sheet follows the ones
// invariant: of the levels before its own: the shell's, then the pages', then the tabs', then the overlays', which the
// invariant: window draws after this shell. The page levels are opened here, empty, so that a page reached later is
// invariant: still placed before the tabs and the overlays, whichever page was drawn first.
const LEVELS = ['default', 'medium', 'page', 'tab'] as const;

type Shown = {
    readonly ask?: Ask;
    readonly clock: () => number;
    readonly find: () => void;
    readonly fleet: Fleet;
    readonly moved?: (at: string) => void;
    readonly pages: readonly PageModule[];
    readonly shell?: App;
    readonly tabs: readonly TabModule[];
    readonly view: ShellView;
    readonly voice?: Voice;
    readonly work?: Work;
};

function focusHeading(): void {
    globalThis.setTimeout(() => {
        const heading = document.querySelector<HTMLElement>('.in h1');
        if (heading !== null) {
            heading.tabIndex = -1;
            heading.classList.add('pgfoc');
            heading.focus({ preventScroll: true });
        }
    }, 0);
}

// invariant: work a page begins where no code awaits it is kept by the composition's work, or by one whose failure is
// said in the live region, never dropped.
function usePageContext(
    shown: Shown,
    address: Addressed,
    open: (route: Route) => void,
    announce: Announce,
): PageContext {
    const { ask, clock, fleet, shell, tabs, work } = shown;
    const { filter, route } = address;
    const asked = useMemo(() => ask ?? announcing(announce), [ask, announce]);
    const held = useMemo(
        () =>
            work ??
            working((error) => {
                announce(error instanceof Error ? error.message : 'The act could not run.');
            }),
        [work, announce],
    );
    return useMemo(
        () => ({
            announce,
            ask: asked,
            begin: held.begin,
            clock,
            filter,
            fleet,
            open,
            route,
            ...(shell === undefined ? {} : { shell }),
            tabs,
        }),
        [announce, asked, held, clock, filter, fleet, open, route, shell, tabs],
    );
}

// invariant: whoever holds the window is told each address it moves to, once the move is drawn, whether a press, a
// invariant: filter, Back or Forward moved it.
function useMoved(address: Addressed, moved: ((at: string) => void) | undefined): void {
    const { route } = address;
    useEffect(() => {
        moved?.(globalThis.location.hash);
    }, [route, moved]);
}

function useArrival(address: Addressed, page: RefObject<HTMLDivElement | null>): void {
    const { moved, trail } = address;
    useEffect(() => {
        if (moved === 'filtered') {
            return;
        }
        page.current?.scrollTo({ top: 0 });
        focusHeading();
    }, [trail, moved, page]);
}

function useOwnTab(address: Addressed, view: ShellView, tabs: readonly TabModule[]): void {
    const { filter, route } = address;
    useEffect(() => {
        if (route.page !== 'machine') {
            return;
        }
        const device = deviceOf(view, route.machine);
        if (device === undefined) {
            return;
        }
        const tab = tabOf(
            route.tab,
            tabsOf(tabs, { device: device.id === route.machine, id: route.machine }),
        );
        if (tab !== route.tab) {
            filter({ ...route, tab });
        }
    }, [route, view, tabs, filter]);
}

function Skip(): ReactElement {
    return (
        <a
            className="skip"
            href="#main"
            onClick={(event) => {
                event.preventDefault();
                focusHeading();
            }}
        >
            Skip to content
        </a>
    );
}

function Column({
    address,
    drawer,
    open,
    page,
    shown,
}: {
    readonly address: Addressed;
    readonly drawer: Drawer;
    readonly open: (route: Route) => void;
    readonly page: RefObject<HTMLDivElement | null>;
    readonly shown: Shown;
}): ReactElement {
    const drawn = pageOf(shown.pages, address.route);
    return (
        <main className="main" id="main" inert={drawer.open}>
            <Top
                address={address}
                drawer={drawer}
                find={shown.find}
                open={open}
                view={shown.view}
            />
            <div className="pg" ref={page}>
                <div className="in">
                    {drawn === undefined ? (
                        <p className="nowhere">
                            No such place. <a href={COMMAND_POST}>Go to the Command post</a>
                        </p>
                    ) : (
                        <drawn.Page route={address.route} />
                    )}
                </div>
            </div>
        </main>
    );
}

function Window({
    address,
    drawer,
    nav,
    note,
    open,
    page,
    setNote,
    shown,
}: {
    readonly address: Addressed;
    readonly drawer: Drawer;
    readonly nav: RefObject<HTMLElement | null>;
    readonly note: null | Soon;
    readonly open: (route: Route) => void;
    readonly page: RefObject<HTMLDivElement | null>;
    readonly setNote: (note: null | Soon) => void;
    readonly shown: Shown;
}): ReactElement {
    return (
        <div className="root">
            <div className="stage">
                <div className="win">
                    <aside
                        aria-label="Sidebar"
                        aria-modal={drawer.open ? 'true' : undefined}
                        className="nav"
                        id="nav"
                        inert={drawer.small && !drawer.open}
                        ref={nav}
                        role={drawer.open ? 'dialog' : undefined}
                    >
                        <Sidebar
                            note={note}
                            open={open}
                            route={address.route}
                            soon={setNote}
                            view={shown.view}
                        />
                    </aside>
                    <div
                        className="scrim"
                        onClick={() => {
                            drawer.show(false);
                        }}
                    />
                    <Column
                        address={address}
                        drawer={drawer}
                        open={open}
                        page={page}
                        shown={shown}
                    />
                </div>
            </div>
        </div>
    );
}

export function Shell(shown: Shown): ReactElement {
    const address = useAddress();
    const nav = useRef<HTMLElement>(null);
    const page = useRef<HTMLDivElement>(null);
    const drawer = useDrawer(nav);
    const [note, setNote] = useState<null | Soon>(null);
    const own = useVoice();
    const { announce, said } = shown.voice ?? own;
    const { open: opened } = address;
    const open = useCallback(
        (to: Route): void => {
            setNote(null);
            if (phone()) {
                drawer.show(false);
            }
            opened(to);
        },
        [opened, drawer],
    );
    useArrival(address, page);
    useMoved(address, shown.moved);
    useOwnTab(address, shown.view, shown.tabs);
    useKeys(
        useMemo(
            () => ({ drawer, find: shown.find, nav, note, setNote }),
            [drawer, shown.find, note],
        ),
    );
    const given = usePageContext(shown, address, open, announce);
    return (
        <PageGiven.Provider value={given}>
            <style href="window-shell" precedence="shell">
                {sheet}
            </style>
            {LEVELS.map((level) => (
                <style href={`window-level-${level}`} key={level} precedence={level} />
            ))}
            <Skip />
            <Window
                address={address}
                drawer={drawer}
                nav={nav}
                note={note}
                open={open}
                page={page}
                setNote={setNote}
                shown={shown}
            />
            <div aria-live="polite" className="vh-only" id="live" role="status">
                {said}
            </div>
        </PageGiven.Provider>
    );
}
