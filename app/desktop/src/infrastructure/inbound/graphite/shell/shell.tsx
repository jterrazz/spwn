import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ReactElement } from 'react';

import '../../../../../../../ui/components/package/src/graphite/graphite.css';
import '../parts/parts.css';
import './shell.css';

import { tabOf } from '../../../../application/routes/route.ts';
import type { Route } from '../../../../application/routes/route.ts';
import { useAddress } from './address.ts';
import { pageOf, tabsOf } from './modules.ts';
import type { PageModule, TabModule } from './modules.ts';
import { Announced, Navigated } from './navigation.tsx';
import type { Navigation } from './navigation.tsx';
import { Sidebar } from './sidebar.tsx';
import type { Soon } from './space.tsx';
import { Top } from './top.tsx';
import { deviceOf } from './view.ts';
import type { ShellView } from './view.ts';

// value: the width under which the sidebar becomes a drawer (UI-SPEC §7 breakpoints).
const PHONE = 720;

function phone(): boolean {
    return globalThis.innerWidth < PHONE;
}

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

function useDrawer(): readonly [boolean, (open: boolean) => void, boolean] {
    const [open, setOpen] = useState(false);
    const [small, setSmall] = useState(phone);
    useEffect(() => {
        const resized = (): void => {
            setSmall(phone());
            if (!phone()) {
                setOpen(false);
            }
        };
        globalThis.addEventListener('resize', resized);
        return () => {
            globalThis.removeEventListener('resize', resized);
        };
    }, []);
    useEffect(() => {
        document.body.classList.toggle('navopen', open);
    }, [open]);
    return [open && small, setOpen, small];
}

function trapped(event: KeyboardEvent, within: HTMLElement): void {
    const stops = [...within.querySelectorAll<HTMLElement>('button:not(:disabled),[href]')].filter(
        (each) => each.tabIndex >= 0 && each.offsetParent !== null,
    );
    const head = stops[0];
    const tail = stops.at(-1);
    if (head === undefined || tail === undefined) {
        return;
    }
    if (event.shiftKey && document.activeElement === head) {
        event.preventDefault();
        tail.focus();
    } else if (!event.shiftKey && document.activeElement === tail) {
        event.preventDefault();
        head.focus();
    }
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

export function Shell({
    find,
    pages,
    tabs,
    view,
}: {
    readonly find: () => void;
    readonly pages: readonly PageModule[];
    readonly tabs: readonly TabModule[];
    readonly view: ShellView;
}): ReactElement {
    const { back, filter, forward, moved, open: opened, route, trail } = useAddress();
    const [drawer, setDrawer, small] = useDrawer();
    const [note, setNote] = useState<Soon | null>(null);
    const [said, announce] = useAnnouncer();
    const nav = useRef<HTMLElement>(null);
    const page = useRef<HTMLDivElement>(null);

    const open = useCallback(
        (to: Route): void => {
            setNote(null);
            if (phone()) {
                setDrawer(false);
            }
            opened(to);
        },
        [opened, setDrawer],
    );

    const showDrawer = useCallback(
        (show: boolean): void => {
            setDrawer(show);
            globalThis.setTimeout(() => {
                if (show) {
                    const mark =
                        nav.current?.querySelector<HTMLElement>('[aria-current=page]') ??
                        nav.current?.querySelector<HTMLElement>('button');
                    mark?.focus();
                } else if (phone()) {
                    document.querySelector<HTMLElement>('.ib.navt')?.focus();
                }
            }, 0);
        },
        [setDrawer],
    );

    useEffect(() => {
        if (moved === 'filtered') {
            return;
        }
        page.current?.scrollTo({ top: 0 });
        focusHeading();
    }, [trail, moved]);

    useEffect(() => {
        if (route.page !== 'machine') {
            return;
        }
        const device = deviceOf(view, route.machine);
        if (device === undefined) {
            return;
        }
        const owned = tabsOf(tabs, { device: device.id === route.machine, id: route.machine });
        const tab = tabOf(route.tab, owned);
        if (tab !== route.tab) {
            filter({ ...route, tab });
        }
    }, [route, view, tabs, filter]);

    useEffect(() => {
        const pressed = (event: KeyboardEvent): void => {
            if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
                event.preventDefault();
                find();
                return;
            }
            if (drawer && nav.current !== null) {
                if (event.key === 'Escape') {
                    event.preventDefault();
                    showDrawer(false);
                } else if (event.key === 'Tab') {
                    trapped(event, nav.current);
                }
                return;
            }
            if (note !== null && event.key === 'Escape') {
                setNote(null);
            }
        };
        const clicked = (event: MouseEvent): void => {
            if (note !== null && !(event.target instanceof Element && event.target.closest('[data-sp]'))) {
                setNote(null);
            }
        };
        document.addEventListener('keydown', pressed);
        document.addEventListener('click', clicked);
        return () => {
            document.removeEventListener('keydown', pressed);
            document.removeEventListener('click', clicked);
        };
    }, [drawer, find, note, showDrawer]);

    const navigation = useMemo<Navigation>(() => ({ filter, open, route, tabs }), [filter, open, route, tabs]);
    const shown = pageOf(pages, route);

    return (
        <Announced.Provider value={announce}>
            <Navigated.Provider value={navigation}>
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
                <div className="root">
                    <div className="stage">
                        <div className="win">
                            <aside
                                aria-label="Sidebar"
                                aria-modal={drawer ? 'true' : undefined}
                                className="nav"
                                id="nav"
                                inert={small && !drawer}
                                ref={nav}
                                role={drawer ? 'dialog' : undefined}
                            >
                                <Sidebar note={note} open={open} route={route} soon={setNote} view={view} />
                            </aside>
                            <div
                                className="scrim"
                                onClick={() => {
                                    showDrawer(false);
                                }}
                            />
                            <main className="main" id="main" inert={drawer}>
                                <Top
                                    back={back}
                                    drawer={drawer}
                                    find={find}
                                    forward={forward}
                                    menu={() => {
                                        showDrawer(!drawer);
                                    }}
                                    open={open}
                                    route={route}
                                    trail={trail}
                                    view={view}
                                />
                                <div className="pg" ref={page}>
                                    <div className="in">
                                        {shown === undefined ? (
                                            <p className="unbuilt" data-unbuilt="">
                                                Not built yet
                                            </p>
                                        ) : (
                                            <shown.Page route={route} />
                                        )}
                                    </div>
                                </div>
                            </main>
                        </div>
                    </div>
                </div>
                <div aria-live="polite" className="vh-only" id="live" role="status">
                    {said}
                </div>
            </Navigated.Provider>
        </Announced.Provider>
    );
}
