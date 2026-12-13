import { Dot } from '../../../../../../../ui/components/package/src/graphite/index.ts';
import { Fragment } from 'react';
import type { ReactElement } from 'react';

import type { Route } from '../../../../application/routes/route.ts';
import type { Trail } from '../../../../application/routes/trail.ts';
import { crumbs } from './crumbs.ts';
import { Icon } from '../parts/icons.tsx';
import type { ShellView } from './view.ts';

export function Top({
    back,
    drawer,
    find,
    forward,
    menu,
    open,
    route,
    trail,
    view,
}: {
    readonly back: () => void;
    readonly drawer: boolean;
    readonly find: () => void;
    readonly forward: () => void;
    readonly menu: () => void;
    readonly open: (route: Route) => void;
    readonly route: Route;
    readonly trail: Trail;
    readonly view: ShellView;
}): ReactElement {
    const here = route.page === 'machine' ? route.machine : null;
    const others = view.running.filter((each) => each.target !== here);
    const first = others[0];
    const path = crumbs(route, view);
    return (
        <header className="top">
            <button
                aria-expanded={drawer}
                aria-label={drawer ? 'Close the menu' : 'Open the menu'}
                className="ib navt"
                onClick={menu}
                type="button"
            >
                <Icon name="menu" />
            </button>
            <button
                aria-label="Back"
                className="ib"
                data-do="back"
                disabled={trail.behind.length === 0}
                onClick={back}
                type="button"
            >
                <Icon name="back" />
            </button>
            <button
                aria-label="Forward"
                className="ib"
                data-do="fwd"
                disabled={trail.ahead.length === 0}
                onClick={forward}
                type="button"
            >
                <Icon name="fwd" />
            </button>
            <nav aria-label="Breadcrumb" className="crumbs">
                {path.map((crumb, index) => {
                    const { to } = crumb;
                    if (to === undefined || index === path.length - 1) {
                        return <b key={crumb.label}>{crumb.label}</b>;
                    }
                    return (
                        <Fragment key={crumb.label}>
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
            <span className="sp" />
            {first === undefined ? null : (
                <button
                    className="opchip"
                    onClick={() => {
                        open({ machine: first.target, page: 'machine', tab: 'overview' });
                    }}
                    type="button"
                >
                    <Dot tone="busy" />
                    {others.length === 1 ? first.label : `${others.length} operations`}
                </button>
            )}
            <button aria-label="Find or do (⌘K)" className="find" onClick={find} type="button">
                <Icon name="search" />
                <span>Find or do…</span>
                <kbd>⌘K</kbd>
            </button>
        </header>
    );
}
