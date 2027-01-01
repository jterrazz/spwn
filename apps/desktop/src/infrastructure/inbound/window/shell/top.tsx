import { Dot, SearchButton } from '@spwn/components/graphite';
import { Fragment } from 'react';
import type { ReactElement } from 'react';

import type { Route } from '../../../../application/routes/route.ts';
import { Icon } from '../parts/icons.tsx';
import { useWaiting } from '../parts/wait.tsx';
import type { Addressed } from './address.ts';
import { Brand, Extras, Shortcuts } from './chrome.tsx';
import { crumbs } from './crumbs.ts';
import type { Drawer } from './drawer.ts';
import type { ShellView } from './view.ts';

type Open = (route: Route) => void;

type Placed = { readonly open: Open; readonly route: Route; readonly view: ShellView };

function Location({ open, route, view }: Placed): ReactElement {
    const path = crumbs(route, view);
    return (
        <nav aria-label="Breadcrumb" className="crumbs">
            {path.map((crumb, index) => {
                const { to } = crumb;
                if (to === undefined || index === path.length - 1) {
                    return <b key={index}>{crumb.label}</b>;
                }
                return (
                    <Fragment key={index}>
                        <button
                            onClick={() => {
                                open(to);
                            }}
                            type="button"
                        >
                            {crumb.label}
                        </button>
                        <span aria-hidden="true">›</span>
                    </Fragment>
                );
            })}
        </nav>
    );
}

// value: where an act that runs is followed: its machine, the images, or the machines while one has no name yet.
function whereOf({ image, target }: ShellView['running'][number]): Route {
    if (target !== '') {
        return { machine: target, page: 'machine', tab: 'overview' };
    }
    return image === true ? { page: 'images' } : { page: 'machines', query: {} };
}

function Chip({ open, route, view }: Placed): null | ReactElement {
    const here = route.page === 'machine' ? route.machine : null;
    const others = view.running.filter((each) => each.target !== here);
    const first = others[0];
    const waiting = useWaiting();
    if (first === undefined) {
        // invariant: the bar speaks for the engine only when no act is said by name, here or on the page.
        return waiting?.calm === true && view.running.length === 0 ? (
            <span className="opchip" role="status">
                <Dot tone="busy" />
                <span>{waiting.acting}</span>
            </span>
        ) : null;
    }
    return (
        <button
            className="opchip"
            onClick={() => {
                open(whereOf(first));
            }}
            type="button"
        >
            <Dot tone="busy" />
            <span>{others.length === 1 ? first.label : `${others.length} operations`}</span>
        </button>
    );
}

function Moves({
    address,
    drawer,
}: {
    readonly address: Addressed;
    readonly drawer: Drawer;
}): ReactElement {
    return (
        <>
            <button
                aria-expanded={drawer.open}
                aria-label={drawer.open ? 'Close the menu' : 'Open the menu'}
                className="ib navt"
                onClick={() => {
                    drawer.show(!drawer.open);
                }}
                type="button"
            >
                <Icon name="menu" />
            </button>
            <button
                aria-label="Back"
                className="ib"
                data-do="back"
                disabled={address.trail.behind.length === 0}
                onClick={address.back}
                type="button"
            >
                <Icon name="back" />
            </button>
            <button
                aria-label="Forward"
                className="ib"
                data-do="fwd"
                disabled={address.trail.ahead.length === 0}
                onClick={address.forward}
                type="button"
            >
                <Icon name="fwd" />
            </button>
        </>
    );
}

export function Top({
    address,
    drawer,
    find,
    open,
    view,
}: {
    readonly address: Addressed;
    readonly drawer: Drawer;
    readonly find: () => void;
    readonly open: Open;
    readonly view: ShellView;
}): ReactElement {
    return (
        <header className="top" data-tauri-drag-region="deep">
            <Brand />
            <Moves address={address} drawer={drawer} />
            <div className="st-trail">
                <Location open={open} route={address.route} view={view} />
                <Shortcuts />
            </div>
            <Chip open={open} route={address.route} view={view} />
            <SearchButton
                className="find"
                onPress={find}
                opensDialog
                shortcut="⌘K"
                shortcutKeys="Meta+K Control+K"
            />
            <Extras />
        </header>
    );
}
