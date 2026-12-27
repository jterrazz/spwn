import { useRef } from 'react';
import type { ReactElement, ReactNode } from 'react';

import { path } from '../../../../application/routes/route.ts';
import type { Route } from '../../../../application/routes/route.ts';
import { Ghost } from '../parts/ghost.tsx';
import { Icon } from '../parts/icons.tsx';
import type { IconName } from '../parts/icons.tsx';
import { Refused } from './refused.tsx';
import { Space } from './space.tsx';
import type { Soon } from './space.tsx';
import { current, Tree } from './tree.tsx';
import { engineName, plural } from './view.ts';
import type { ShellView } from './view.ts';

type Open = (route: Route) => void;

const SETUP: readonly (readonly [Route, IconName, string])[] = [
    [{ page: 'devices' }, 'host', 'Devices'],
    [{ page: 'extensions' }, 'ext', 'Extensions'],
    [{ page: 'settings' }, 'gear', 'Settings'],
];

function Row({
    at,
    children,
    icon,
    label,
    open,
    place,
    to,
}: {
    readonly at: string;
    readonly children?: ReactNode;
    readonly icon: IconName;
    readonly label: string;
    readonly open: Open;
    readonly place: string;
    readonly to: Route;
}): ReactElement {
    return (
        <button
            aria-current={current(at, place)}
            className="ni"
            onClick={() => {
                open(to);
            }}
            type="button"
        >
            <span className="nic">
                <Icon name={icon} />
            </span>
            <span className="lb">{label}</span>
            <span className="tr">{children}</span>
        </button>
    );
}

function Badge({ now }: { readonly now: null | number }): null | ReactElement {
    const before = useRef(now);
    const ticked = now !== null && before.current !== null && now < before.current;
    before.current = now;
    if (now === null) {
        return (
            <span aria-label="Needs not read yet" className="nb unread">
                —
            </span>
        );
    }
    if (now === 0) {
        return null;
    }
    return (
        <span aria-label={plural(now, 'need')} className={ticked ? 'nb tick' : 'nb'}>
            {now}
        </span>
    );
}

const PAGES: readonly (readonly [Route, IconName, string, string])[] = [
    [{ page: 'overview', query: {} }, 'home', 'Command post', 'overview'],
    [{ page: 'machines', query: {} }, 'cube', 'Machines', 'machines'],
    [{ page: 'library', query: {} }, 'shapes', 'Library', 'library'],
    [{ page: 'journal', query: {} }, 'book', 'Journal', 'journal'],
];

function Pages({
    at,
    now,
    open,
}: {
    readonly at: string;
    readonly now: null | number;
    readonly open: Open;
}): ReactElement {
    return (
        <div>
            {PAGES.map(([to, icon, label, place]) => (
                <Row
                    at={at}
                    icon={icon}
                    key={place}
                    label={label}
                    open={open}
                    place={place}
                    to={to}
                >
                    {place === 'overview' ? <Badge now={now} /> : null}
                </Row>
            ))}
        </div>
    );
}

function EngineLine({
    at,
    open,
    view,
}: {
    readonly at: string;
    readonly open: Open;
    readonly view: ShellView;
}): ReactElement {
    const name = engineName(view);
    return (
        <nav aria-label="Set up" className="nfoot">
            {view.engine.absent === undefined ? null : <Refused line={view.engine.absent} />}
            <div className="eng" title={name}>
                <span aria-label={name} className="gw" role="img">
                    <Ghost pose={view.engine.pose} size={20} />
                </span>
                <span className="sp" />
                {SETUP.map(([to, icon, label]) => (
                    <button
                        aria-current={current(at, path(to))}
                        aria-label={label}
                        className="ib"
                        key={label}
                        onClick={() => {
                            open(to);
                        }}
                        title={label}
                        type="button"
                    >
                        <Icon name={icon} />
                    </button>
                ))}
            </div>
        </nav>
    );
}

export function Sidebar({
    note,
    open,
    route,
    soon,
    view,
}: {
    readonly note: null | Soon;
    readonly open: Open;
    readonly route: Route;
    readonly soon: (space: null | Soon) => void;
    readonly view: ShellView;
}): ReactElement {
    const at = path(route);
    return (
        <>
            <div className="lights" data-tauri-drag-region="deep">
                <span aria-hidden="true" className="lt">
                    <i />
                    <i />
                    <i />
                </span>
            </div>
            <Space note={note} press={soon} />
            <nav aria-label="Pages" className="nl">
                <Pages at={at} now={view.now} open={open} />
                <Tree at={at} devices={view.devices} open={open} />
            </nav>
            <EngineLine at={at} open={open} view={view} />
        </>
    );
}
