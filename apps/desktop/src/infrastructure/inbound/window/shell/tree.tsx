import { Dot } from '@spwn/components/graphite';
import { memo, useEffect, useState } from 'react';
import type { ReactElement } from 'react';

import { alike } from '../../../../application/fleet/same.ts';
import type { Route } from '../../../../application/routes/route.ts';
import { Icon } from '../parts/icons.tsx';
import { OperationLine } from '../parts/operation.tsx';
import { Mini } from '../ui/computer.tsx';
import { Mark as DeviceMark } from '../ui/marks.tsx';
import { Sections } from './sections.tsx';
import type { TreeDevice, TreeMachine } from './view.ts';

type Open = (route: Route) => void;

export function current(at: string, place: string): 'page' | undefined {
    return at === place || at.startsWith(`${place}/`) ? 'page' : undefined;
}

function machine(id: string): Route {
    return { machine: id, page: 'machine', tab: 'overview' };
}

function ChildOf({
    here,
    item,
    open,
}: {
    readonly here: 'page' | undefined;
    readonly item: TreeMachine;
    readonly open: Open;
}): ReactElement {
    return (
        <div className="guest-row">
            <button
                aria-current={here}
                className="ni child"
                data-target={item.id}
                onClick={() => {
                    open(machine(item.id));
                }}
                title={item.word}
                type="button"
            >
                <span className="nic">
                    <Mini host={false} mac={item.mac === true} />
                </span>
                <span className="lb">{item.name}</span>
                <span className="tr">
                    <Dot
                        ripple={item.spawned === true && item.waits !== true}
                        tone={item.spawned === true && item.waits !== true ? 'ok' : item.tone}
                    />
                    {item.waits === true ? <span className="vh-only">Waits for you</span> : null}
                </span>
                {item.spawning === undefined ? null : (
                    <span className="nbl">
                        <OperationLine {...item.spawning} size="name" />
                    </span>
                )}
            </button>
            <Sections id={item.id} name={item.name} />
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
    device,
    fold,
    folded,
}: {
    readonly device: TreeDevice;
    readonly fold: () => void;
    readonly folded: boolean;
}): ReactElement {
    return (
        <button
            aria-expanded={!folded}
            aria-label={`${folded ? 'Show' : 'Hide'} the machines of ${device.name}`}
            className="fold"
            hidden={!device.machines.length}
            onClick={fold}
            type="button"
        >
            <Icon name={folded ? 'chev' : 'down'} />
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
    const answers = device.reach !== 'away';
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
                <Fold device={device} fold={fold} folded={folded} />
            </div>
            {folded
                ? null
                : device.machines.map((item) => (
                      <Child
                          here={current(at, `machine/${encodeURIComponent(item.id)}`)}
                          item={item}
                          key={item.id}
                          open={open}
                      />
                  ))}
        </>
    );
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
    const [folds, setFolds] = useState<Readonly<Record<string, boolean>>>({});
    const parent = devices.find((device) =>
        device.machines.some((item) => at === `machine/${encodeURIComponent(item.id)}`),
    )?.id;
    useEffect(() => {
        if (parent !== undefined && parent !== '') {
            setFolds((before) =>
                before[parent] === true ? { ...before, [parent]: false } : before,
            );
        }
    }, [parent, at]);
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
                    <Device
                        at={at}
                        device={device}
                        fold={() => {
                            setFolds((before) => ({
                                ...before,
                                [device.id]: before[device.id] !== true,
                            }));
                        }}
                        folded={folds[device.id] === true}
                        open={open}
                    />
                </div>
            ))}
        </div>
    );
}
