import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { ReactElement, RefObject } from 'react';

import type { Ask, Opens } from '../../../../application/fleet/acts.ts';
import type { Fleet } from '../../../../application/fleet/gateway.ts';
import type { Shell as App } from '../../../../application/gateway/shell.ts';
import { working } from '../../../../application/gateway/work.ts';
import type { Work } from '../../../../application/gateway/work.ts';
import { HOME, path, tabOf } from '../../../../application/routes/route.ts';
import type { Route } from '../../../../application/routes/route.ts';
import { PageReads } from '../parts/wait.tsx';
import { spoken } from '../parts/worded.tsx';
import { useAddress, useToldAt } from './address.ts';
import type { Addressed } from './address.ts';
import { announcing } from './ask.tsx';
import { PageGiven } from './context.tsx';
import type { Announce, PageContext } from './context.tsx';
import { phone, useDrawer } from './drawer.ts';
import type { Drawer } from './drawer.ts';
import { focusHeading } from './holding.ts';
import { useKeys } from './keys.ts';
import { pageOf, tabsOf } from './modules.ts';
import type { PageModule, TabModule } from './modules.ts';
import { useNoticed } from './noticed.ts';
import { useRail } from './rail.tsx';
import { Sidebar } from './sidebar.tsx';
import { Skip } from './skip.tsx';
import type { Soon } from './space.tsx';
import { cutOf } from './stale.tsx';
import { Top } from './top.tsx';
import { deviceOf } from './view.ts';
import type { ShellView } from './view.ts';
import { useVoice } from './voice.ts';
import type { Voice } from './voice.ts';

import sheet from './shell.css?inline';

// value: where a route no page draws sends the owner: the Command post.
const COMMAND_POST = `#/${path(HOME)}`;

// invariant: hoist sheets into the head in level order, including pages that open later.
const LEVELS = ['default', 'medium', 'page', 'tab'] as const;

type Shown = {
    readonly ask?: Ask;
    readonly clock: () => number;
    readonly find: () => void;
    readonly fleet: Fleet;
    readonly moved?: (at: string) => void;
    readonly opens?: Opens;
    readonly pages: readonly PageModule[];
    readonly shell?: App;
    readonly tabs: readonly TabModule[];
    readonly view: ShellView;
    readonly voice?: Voice;
    readonly work?: Work;
};

// invariant: work a page begins where no code awaits it is kept by the composition's work, or by one whose failure is
// said in the live region, never dropped.
function usePageContext(
    shown: Shown,
    address: Addressed,
    open: (route: Route) => void,
    announce: Announce,
): PageContext {
    const { ask, clock, fleet, opens, shell, tabs, work } = shown;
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
            ...(opens === undefined ? {} : { opens }),
            route,
            ...(shell === undefined ? {} : { shell }),
            tabs,
        }),
        [announce, asked, held, clock, filter, fleet, open, opens, route, shell, tabs],
    );
}

// invariant: a page is drawn with its title focused: no key pressed on it can come before.
function useArrival(address: Addressed, page: RefObject<HTMLDivElement | null>): void {
    const { moved, trail } = address;
    useLayoutEffect(() => {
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
        if (
            !tabs.some((one) => one.id === route.tab) &&
            (view.readingExtensions === true || Object.hasOwn(view.extensions, route.tab))
        ) {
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
            <PageReads page={page} refreshing={shown.view.refreshing}>
                {drawn === undefined ? (
                    <p className="nowhere">
                        No such place. <a href={COMMAND_POST}>Go to the Command post</a>
                    </p>
                ) : (
                    <drawn.Page route={address.route} />
                )}
            </PageReads>
        </main>
    );
}

type WindowProps = {
    readonly address: Addressed;
    readonly drawer: Drawer;
    readonly nav: RefObject<HTMLElement | null>;
    readonly note: null | Soon;
    readonly open: (route: Route) => void;
    readonly page: RefObject<HTMLDivElement | null>;
    readonly setNote: (note: null | Soon) => void;
    readonly shown: Shown;
};
function Window({
    address,
    drawer,
    nav,
    note,
    open,
    page,
    setNote,
    shown,
}: WindowProps): ReactElement {
    const rail = useRail(drawer.small);
    const cut = useRef(false);
    cut.current = cutOf(shown.view.refreshing, cut.current);
    return (
        <div className="root" data-cut={cut.current || undefined}>
            <div className="stage">
                <div className="win" ref={rail.frame} style={rail.style}>
                    <aside
                        aria-label="Sidebar"
                        aria-modal={drawer.open ? 'true' : undefined}
                        className="nav"
                        id="nav"
                        inert={rail.collapsed || (drawer.small && !drawer.open)}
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
                    {rail.handle}
                    {rail.toggle}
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
    useToldAt(address, shown.moved);
    useOwnTab(address, shown.view, shown.tabs);
    useNoticed(shown.shell, shown.view, open, address.route);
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
                {spoken(said)}
            </div>
        </PageGiven.Provider>
    );
}
