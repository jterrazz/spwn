import React, { useEffect, useRef } from 'react';

import type { Route } from '../../../../application/routes/route.ts';
import { seatOf } from '../pages/machine/machine.ts';
import { tabItemsOf } from '../pages/machine/tabs.ts';
import { Icon } from '../parts/icons.tsx';
import { usePage } from './context.tsx';
import { Btn, I, place, symbol, useValue } from './controls.tsx';
import type { Drawer } from './drawer.ts';
import { tabOf } from './modules.ts';
import { SectionContext } from './sections.tsx';
import type { Target } from './sections.tsx';
import { step } from './sidebar-keys.ts';
import { Tree } from './tree.tsx';
import type { ShellView } from './view.ts';

const groups = [
    [
        'Workspace',
        [
            ['overview', 'Home', 'house'],
            ['machines', 'Machines', 'stack'],
            ['build', 'Machinefiles', 'draft'],
            ['extensions', 'Extensions', 'blocks'],
        ],
    ],
] as const;

function useSectionMenu(target: null | Target, count: number, available: boolean) {
    const menu = useRef<HTMLDivElement>(null);
    useEffect(() => {
        const box = menu.current;
        if (!box) {
            return;
        }
        const position = () => {
            if (!box.matches(':popover-open') || !target) {
                return;
            }
            if (!target.anchor.isConnected || !available) {
                box.hidePopover();
                return;
            }
            const a = target.anchor.getBoundingClientRect();
            const left = Math.max(8, Math.min(innerWidth - box.offsetWidth - 8, a.right + 12));
            const top = Math.max(8, Math.min(innerHeight - box.offsetHeight - 8, a.top - 10));
            box.style.left = `${left}px`;
            box.style.top = `${top}px`;
        };
        position();
        box.addEventListener('toggle', position);
        window.addEventListener('resize', position);
        const scroll = (e: Event) => {
            if (
                e.target instanceof Node &&
                !box.contains(e.target) &&
                box.matches(':popover-open')
            ) {
                box.hidePopover();
            }
        };
        document.addEventListener('scroll', scroll, true);
        return () => {
            box.removeEventListener('toggle', position);
            window.removeEventListener('resize', position);
            document.removeEventListener('scroll', scroll, true);
        };
    }, [target, count, available]);

    return menu;
}
function SectionList({
    target,
    devices,
    tabs,
    extensions,
}: {
    target: null | Target;
    devices: Parameters<typeof seatOf>[0];
    tabs: Parameters<typeof tabItemsOf>[0];
    extensions: Parameters<typeof tabItemsOf>[2];
}) {
    const { route, open } = usePage();
    const seat = target && seatOf(devices, target.id);
    const items = seat ? tabItemsOf(tabs, seat, extensions, 0) : [];
    const menu = useSectionMenu(target, items.length, Boolean(seat));
    return (
        <div
            aria-label={`${target?.name} sections`}
            className="scope-menu"
            id="machine-sections"
            popover="auto"
            ref={menu}
            role="group"
        >
            {target && (
                <>
                    <strong>{target.name}</strong>
                    {items.map((item, i) => (
                        <React.Fragment key={item.id}>
                            {item.extension && items[i - 1]?.extension !== true && (
                                <small>Extensions</small>
                            )}
                            <button
                                aria-current={
                                    route.page === 'machine' &&
                                    route.machine === target.id &&
                                    route.tab === item.id
                                        ? 'page'
                                        : undefined
                                }
                                onClick={() => {
                                    menu.current?.hidePopover();
                                    open(place(target.id, item.id));
                                }}
                                type="button"
                            >
                                {item.icon ? (
                                    <Icon name={item.icon} />
                                ) : (
                                    <I n={symbol[item.id] ?? 'layers'} />
                                )}
                                {item.label}
                            </button>
                        </React.Fragment>
                    ))}
                </>
            )}
        </div>
    );
}

function Workspace({ badge }: { badge: React.ReactNode }) {
    const { route: r } = usePage();
    const aliases: Partial<Record<Route['page'], string>> = {
        images: 'build',
        library: 'build',
        compose: 'build',
        machinefile: 'build',
        extension: 'extensions',
        health: 'overview',
        rules: 'overview',
    };
    const group = aliases[r.page] ?? r.page;
    return (
        <>
            {' '}
            {groups.map(([label, links]) => (
                <section key={label}>
                    <h2>{label}</h2>
                    {links.map(([id, text, icon]) => (
                        <Btn
                            aria-current={group === id ? 'page' : undefined}
                            aria-label={text}
                            data-nav={id}
                            i={icon}
                            key={id}
                            title={text}
                            to={id}
                        >
                            <span className="nav-label">{text}</span>
                            {id === 'overview' && badge}
                        </Btn>
                    ))}
                </section>
            ))}
        </>
    );
}
function useNavigation() {
    const { route: r, open, fleet, tabs } = usePage();

    const devices = useValue(fleet.devices) ?? [];
    const extensions = useValue(fleet.extensions) ?? [];
    const selected = r.page === 'machine' ? r.machine : undefined;
    const [target, setTarget] = React.useState<null | Target>(null);
    const tree = useRef<HTMLDivElement>(null);
    useEffect(() => {
        tree.current?.querySelector('[aria-current=page]')?.scrollIntoView({ block: 'nearest' });
    }, [selected]);
    function navigate(next: Route) {
        if (next.page !== 'machine') {
            open(next);
            return;
        }
        const { machine } = next;
        const seat = seatOf(devices, machine);
        const requested =
            r.page === 'machine' ? r.tab : r.page === 'extension' ? tabOf(r.id) : 'overview';
        const supported =
            seat && tabItemsOf(tabs, seat, extensions, 0).some((t) => t.id === requested);
        open(place(machine, supported === true ? requested : 'overview'));
    }
    const latest = React.useRef(navigate);
    React.useLayoutEffect(() => {
        latest.current = navigate;
    });
    const select = React.useCallback((next: Route) => {
        latest.current(next);
    }, []);

    return { r, target, setTarget, tree, select, selected, devices, extensions, tabs };
}
function DevicesHead({ page }: { page: Route['page'] }) {
    return (
        <div className="sp-nav-head">
            <h2 aria-hidden="true">Devices</h2>
            <Btn
                aria-current={page === 'devices' ? 'page' : undefined}
                aria-label="Manage devices"
                title="Manage devices"
                to="devices"
            >
                Manage
            </Btn>
        </div>
    );
}
export function Navigator({
    view,
    drawer,
    badge,
}: {
    view: ShellView;
    drawer: Drawer;
    badge: React.ReactNode;
}) {
    const { filter } = usePage();
    const { r, target, setTarget, tree, select, selected, devices, extensions, tabs } =
        useNavigation();
    const move = (id: string) => {
        if (!drawer.small && r.page === 'machine' && r.tab === 'overview') {
            filter(place(id));
        }
    };
    return (
        <nav aria-label="Workspace" className="sp-nav">
            <Workspace badge={badge} />
            <section>
                <DevicesHead page={r.page} />
                <div
                    className="sp-machine-list"
                    onKeyDown={(e) => {
                        step(e, move);
                    }}
                    ref={tree}
                >
                    <SectionContext.Provider value={setTarget}>
                        <Tree
                            at={
                                selected === undefined
                                    ? ''
                                    : `machine/${encodeURIComponent(selected)}`
                            }
                            devices={view.devices}
                            open={select}
                        />
                    </SectionContext.Provider>
                    <SectionList
                        devices={devices}
                        extensions={extensions}
                        tabs={tabs}
                        target={target}
                    />
                    {!view.devices.length && (
                        <Btn i="plus" to="devices">
                            Connect a device
                        </Btn>
                    )}
                </div>
            </section>
        </nav>
    );
}
