import { Dot } from '@spwn/components/graphite';
import { memo, useCallback, useEffect, useMemo, useState } from 'react';
import type { ReactElement } from 'react';

import { makerSaid, nested, stepsOf } from '../../../../application/fleet/family.ts';
import { alike } from '../../../../application/fleet/same.ts';
import type { Route } from '../../../../application/routes/route.ts';
import { Icon } from '../parts/icons.tsx';
import { OperationLine } from '../parts/operation.tsx';
import { Mini } from '../ui/computer.tsx';
import { Mark as DeviceMark } from '../ui/marks.tsx';
import { Sections } from './sections.tsx';
import { shownOf } from './shown.ts';
import type { Shown } from './shown.ts';
import type { TreeDevice } from './view.ts';

type Folds = Readonly<Record<string, boolean>>;
type Open = (route: Route) => void;

export function current(at: string, place: string): 'page' | undefined {
    return at === place || at.startsWith(`${place}/`) ? 'page' : undefined;
}

function machine(id: string): Route {
    return { machine: id, page: 'machine', tab: 'overview' };
}

// value: how far a machine stands in under the one that made it.
const inset = (depth: number): number => 12 * stepsOf(depth);

// value: the state of a machine, and what is folded under it: how many, and the mark of one that needs its owner.
function Trail({ shown: { asks, folded, hidden, item } }: { readonly shown: Shown }): ReactElement {
    const spawned = item.spawned === true && item.waits !== true;
    return (
        <span className={folded ? 'tr counted' : 'tr'}>
            {folded ? <span className="t3 small">{hidden}</span> : null}
            <Dot ripple={spawned} tone={asks ?? (spawned ? 'ok' : item.tone)} />
            {item.waits === true ? <span className="vh-only">Waits for you</span> : null}
            {asks === undefined ? null : (
                <span className="vh-only">A machine under it needs you</span>
            )}
        </span>
    );
}

function ChildOf({
    fold,
    here,
    open,
    shown,
}: {
    readonly fold: (id: string) => void;
    readonly here: 'page' | undefined;
    readonly open: Open;
    readonly shown: Shown;
}): ReactElement {
    const { depth, folded, item, made } = shown;
    const word = [item.word, makerSaid(item.maker, depth)].filter(Boolean).join(' · ');
    return (
        <div className="guest-row">
            <button
                aria-current={here}
                className="ni child"
                data-depth={depth || undefined}
                data-target={item.id}
                onClick={() => {
                    open(machine(item.id));
                }}
                style={depth === 0 ? undefined : { paddingLeft: 38 + inset(depth) }}
                title={word}
                type="button"
            >
                <span className="nic">
                    <Mini host={false} mac={item.mac === true} />
                </span>
                <span className="lb" title={item.name}>
                    {item.name}
                </span>
                <Trail shown={shown} />
                {item.spawning === undefined ? null : (
                    <span className="nbl">
                        <OperationLine {...item.spawning} size="name" />
                    </span>
                )}
            </button>
            <Sections id={item.id} name={item.name} />
            {made === 0 ? null : (
                <Fold
                    fold={() => {
                        fold(item.id);
                    }}
                    folded={folded}
                    left={18 + inset(depth)}
                    said={`the machines ${item.name} made`}
                />
            )}
        </div>
    );
}

// invariant: a machine is drawn again only when what it says changed, whatever became of those beside it.
const Child = memo(ChildOf, alike);

function Mark({
    device,
    folded,
}: {
    readonly device: TreeDevice;
    readonly folded: boolean;
}): null | ReactElement {
    if (device.reach === 'away') {
        return (
            <>
                <Dot tone="off" />
                <span className="vh-only">{device.word ?? 'Away'}</span>
            </>
        );
    }
    if (!folded || (device.reach === 'ok' && device.unlisted === true)) {
        return null;
    }
    return (
        <span className="t3 small">
            {device.reach === 'unmeasured' ? '—' : device.machines.length}
        </span>
    );
}

function Fold({
    empty = false,
    fold,
    folded,
    left,
    said,
}: {
    readonly empty?: boolean;
    readonly fold: () => void;
    readonly folded: boolean;
    readonly left?: number;
    readonly said: string;
}): ReactElement {
    return (
        <button
            aria-expanded={!folded}
            aria-label={`${folded ? 'Show' : 'Hide'} ${said}`}
            className="fold"
            hidden={empty}
            onClick={fold}
            style={left === undefined ? undefined : { left }}
            type="button"
        >
            <Icon name={folded ? 'chev' : 'down'} />
        </button>
    );
}

function Guests({
    at,
    fold,
    folds,
    machines,
    open,
}: {
    readonly at: string;
    readonly fold: (id: string) => void;
    readonly folds: Folds;
    readonly machines: TreeDevice['machines'];
    readonly open: Open;
}): readonly ReactElement[] {
    const shown = useMemo(() => shownOf(machines, folds), [machines, folds]);
    return shown.map((one) => (
        <Child
            fold={fold}
            here={current(at, `machine/${encodeURIComponent(one.item.id)}`)}
            key={one.item.id}
            open={open}
            shown={one}
        />
    ));
}

function Device({
    at,
    device,
    fold,
    folds,
    open,
}: {
    readonly at: string;
    readonly device: TreeDevice;
    readonly fold: (id: string) => void;
    readonly folds: Folds;
    readonly open: Open;
}): ReactElement {
    const answers = device.reach !== 'away';
    const folded = folds[device.id] === true;
    return (
        <>
            <div className="nh">
                <button
                    aria-current={current(at, `machine/${encodeURIComponent(device.id)}`)}
                    className={answers ? 'ni host' : 'ni host away'}
                    data-target={device.id}
                    onClick={() => {
                        open(machine(device.id));
                    }}
                    type="button"
                >
                    <DeviceMark name="device" />
                    <span className="lb">
                        {device.name}{' '}
                        {answers ? (
                            <span className="sub">{device.local ? 'Local' : 'Remote'}</span>
                        ) : null}
                    </span>
                    <span className="tr">
                        <Mark device={device} folded={folded} />
                    </span>
                </button>
                <Sections id={device.id} name={device.name} />
                <Fold
                    empty={device.machines.length === 0}
                    fold={() => {
                        fold(device.id);
                    }}
                    folded={folded}
                    said={`the machines of ${device.name}`}
                />
            </div>
            {folded ? null : (
                <Guests at={at} fold={fold} folds={folds} machines={device.machines} open={open} />
            )}
        </>
    );
}

// value: what stands over the machine of the open page: its device, then the machines it is under.
function overOf(devices: readonly TreeDevice[], at: string): readonly string[] {
    for (const device of devices) {
        const found = nested(device.machines).find(
            ({ item }) => at === `machine/${encodeURIComponent(item.id)}`,
        );
        if (found !== undefined) {
            return [device.id, ...found.above];
        }
    }
    return [];
}

export function Tree({
    at,
    devices,
    open,
}: {
    readonly at: string;
    readonly devices: readonly TreeDevice[];
    readonly open: Open;
}): ReactElement {
    const [folds, setFolds] = useState<Folds>({});
    const over = overOf(devices, at);
    const [parent] = over;
    const held = over.join('\n');
    useEffect(() => {
        const opened = held.split('\n');
        setFolds((before) =>
            opened.some((id) => before[id] === true)
                ? { ...before, ...Object.fromEntries(opened.map((id) => [id, false])) }
                : before,
        );
    }, [held, at]);
    const fold = useCallback((id: string) => {
        setFolds((before) => ({ ...before, [id]: before[id] !== true }));
    }, []);
    return (
        <div aria-label="Devices and their machines" role="group">
            {devices.map((device) => (
                <div
                    aria-label={device.name}
                    className="host-group"
                    data-inside={
                        parent === device.id ||
                        at === `machine/${encodeURIComponent(device.id)}` ||
                        undefined
                    }
                    key={device.id}
                    role="group"
                >
                    <Device at={at} device={device} fold={fold} folds={folds} open={open} />
                </div>
            ))}
        </div>
    );
}
