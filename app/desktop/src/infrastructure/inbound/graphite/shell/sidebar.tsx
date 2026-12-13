import { Dot } from '../../../../../../../ui/components/package/src/graphite/index.ts';
import { useRef, useState } from 'react';
import type { ReactElement, ReactNode } from 'react';

import { path } from '../../../../application/routes/route.ts';
import type { Route } from '../../../../application/routes/route.ts';
import { Ghost } from '../parts/ghost.tsx';
import { Icon } from '../parts/icons.tsx';
import { OperationLine } from '../parts/operation.tsx';
import type { IconName } from '../parts/icons.tsx';
import { Space } from './space.tsx';
import type { Soon } from './space.tsx';
import { engineName, plural } from './view.ts';
import type { ShellView, TreeDevice, TreeMachine } from './view.ts';

type Open = (route: Route) => void;

const SETUP: readonly (readonly [Route, IconName, string])[] = [
    [{ page: 'devices' }, 'host', 'Devices'],
    [{ page: 'extensions' }, 'ext', 'Extensions'],
    [{ page: 'settings' }, 'gear', 'Settings'],
];

function current(at: string, place: string): 'page' | undefined {
    return at === place || at.startsWith(`${place}/`) ? 'page' : undefined;
}

function machine(id: string): Route {
    return { machine: id, page: 'machine', tab: 'overview' };
}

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

function Child({ at, item, open }: { readonly at: string; readonly item: TreeMachine; readonly open: Open }): ReactElement {
    return (
        <button
            aria-current={current(at, `machine/${encodeURIComponent(item.id)}`)}
            className="ni child"
            onClick={() => {
                open(machine(item.id));
            }}
            type="button"
        >
            <span className="nic">
                <Icon name={item.icon} />
            </span>
            <span className="lb">{item.name}</span>
            <span className="tr">
                <Dot tone={item.tone} />
            </span>
            {item.spawning === undefined ? null : (
                <span className="nbl">
                    <OperationLine {...item.spawning} size="name" />
                </span>
            )}
        </button>
    );
}

function Device({
    at,
    device,
    fold,
    folded,
    open,
}: {
    readonly at: string;
    readonly device: TreeDevice;
    readonly fold: () => void;
    readonly folded: boolean;
    readonly open: Open;
}): ReactElement {
    const answers = device.reach === 'ok';
    const mark = answers ? (
        folded ? (
            <span className="t3 small">{device.machines.length}</span>
        ) : null
    ) : (
        <>
            <Dot tone="off" />
            <span className="vh-only">Unreachable</span>
        </>
    );
    return (
        <>
            <div className="nh">
                <button
                    aria-current={current(at, `machine/${encodeURIComponent(device.id)}`)}
                    className={answers ? 'ni host' : 'ni host away'}
                    onClick={() => {
                        open(machine(device.id));
                    }}
                    type="button"
                >
                    <span className="lb">
                        {device.name}
                        {answers ? <span className="sub">{device.local ? 'Local' : 'Remote'}</span> : null}
                    </span>
                    <span className="tr">{mark}</span>
                </button>
                <button
                    aria-expanded={!folded}
                    aria-label={`${folded ? 'Show' : 'Hide'} the machines of ${device.name}`}
                    className="fold"
                    onClick={fold}
                    type="button"
                >
                    <Icon name={folded ? 'chev' : 'down'} />
                </button>
            </div>
            {folded ? null : device.machines.map((item) => <Child at={at} item={item} key={item.id} open={open} />)}
        </>
    );
}

function Badge({ now }: { readonly now: number }): ReactElement | null {
    const before = useRef(now);
    const ticked = now < before.current;
    before.current = now;
    if (now === 0) {
        return null;
    }
    return (
        <span aria-label={plural(now, 'need')} className={ticked ? 'nb tick' : 'nb'}>
            {now}
        </span>
    );
}

export function Sidebar({
    note,
    open,
    route,
    soon,
    view,
}: {
    readonly note: Soon | null;
    readonly open: Open;
    readonly route: Route;
    readonly soon: (space: Soon | null) => void;
    readonly view: ShellView;
}): ReactElement {
    const [folds, setFolds] = useState<Readonly<Record<string, boolean>>>({});
    const at = path(route);
    const name = engineName(view);
    return (
        <>
            <div className="lights">
                <span aria-hidden="true" className="lt">
                    <i />
                    <i />
                    <i />
                </span>
            </div>
            <Space note={note} press={soon} />
            <nav aria-label="Pages" className="nl">
                <div>
                    <Row at={at} icon="home" label="Command post" open={open} place="overview" to={{ page: 'overview', query: {} }}>
                        <Badge now={view.now} />
                    </Row>
                    <Row at={at} icon="cube" label="Machines" open={open} place="machines" to={{ page: 'machines', query: {} }} />
                    <Row at={at} icon="shapes" label="Library" open={open} place="library" to={{ page: 'library', query: {} }} />
                    <Row at={at} icon="book" label="Journal" open={open} place="journal" to={{ page: 'journal', query: {} }} />
                </div>
                <div aria-label="Devices and their machines" role="group">
                    {view.devices.map((device) => (
                        <Device
                            at={at}
                            device={device}
                            fold={() => {
                                setFolds((before) => ({ ...before, [device.id]: before[device.id] !== true }));
                            }}
                            folded={folds[device.id] === true}
                            key={device.id}
                            open={open}
                        />
                    ))}
                </div>
            </nav>
            <nav aria-label="Set up" className="nfoot">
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
        </>
    );
}
