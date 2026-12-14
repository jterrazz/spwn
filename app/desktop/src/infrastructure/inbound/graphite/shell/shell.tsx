import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ReactElement, RefObject } from 'react';

import type { Ask } from '../../../../application/fleet/acts.ts';
import { tabOf } from '../../../../application/routes/route.ts';
import type { Route } from '../../../../application/routes/route.ts';
import { useAddress } from './address.ts';
import type { Addressed } from './address.ts';
import { announcing, Asked } from './ask.tsx';
import { phone, useDrawer } from './drawer.ts';
import type { Drawer } from './drawer.ts';
import { useKeys } from './keys.ts';
import { pageOf, tabsOf } from './modules.ts';
import type { PageModule, TabModule } from './modules.ts';
import { Announced, Navigated } from './navigation.tsx';
import type { Navigation } from './navigation.tsx';
import { Sidebar } from './sidebar.tsx';
import type { Soon } from './space.tsx';
import { Top } from './top.tsx';
import { deviceOf } from './view.ts';
import type { ShellView } from './view.ts';

import sheet from './shell.css?inline';

type Shown = {
    readonly ask?: Ask;
    readonly find: () => void;
    readonly pages: readonly PageModule[];
    readonly tabs: readonly TabModule[];
    readonly view: ShellView;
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

function useAnnouncer(): readonly [string, (said: string) => void] {
    const [said, setSaid] = useState('');
    const announce = useCallback((next: string): void => {
        setSaid('');
        globalThis.setTimeout(() => {
            setSaid(next);
        }, 30);
    }, []);
    return [said, announce];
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
                        <p className="unbuilt" data-unbuilt="">
                            Not built yet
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
    const [said, announce] = useAnnouncer();
    const { filter, open: opened, route } = address;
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
    useOwnTab(address, shown.view, shown.tabs);
    useKeys(
        useMemo(
            () => ({ drawer, find: shown.find, nav, note, setNote }),
            [drawer, shown.find, note],
        ),
    );
    const asked = useMemo(() => shown.ask ?? announcing(announce), [shown.ask, announce]);
    const navigation = useMemo<Navigation>(
        () => ({ filter, open, route, tabs: shown.tabs }),
        [filter, open, route, shown.tabs],
    );
    return (
        <Announced.Provider value={announce}>
            <Asked.Provider value={asked}>
                <Navigated.Provider value={navigation}>
                    <style>{sheet}</style>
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
                </Navigated.Provider>
            </Asked.Provider>
        </Announced.Provider>
    );
}
