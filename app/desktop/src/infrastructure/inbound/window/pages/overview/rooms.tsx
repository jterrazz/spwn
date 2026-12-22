import { Dot, Section, ShareBar } from '@spwn/components/graphite';
import { useCallback, useEffect, useState } from 'react';
import type { ReactElement } from 'react';

import type { Device, Operation, Series } from '../../../../../application/fleet/model.ts';
import { servedOf } from '../../../../../application/fleet/read.ts';
import { gb, plural } from '../../../../../application/fleet/said.ts';
import type { Route } from '../../../../../application/routes/route.ts';
import { lastReadOf, latest } from '../../parts/activity.ts';
import type { Strain } from '../../parts/activity.ts';
import { Icon } from '../../parts/icons.tsx';
import { useActivity } from '../../parts/readings.ts';
import { usePage } from '../../shell/context.tsx';
import { onEnter } from './linked.ts';
import { roomOf } from './post.ts';
import type { Room } from './post.ts';
import { Spark } from './spark.tsx';

function Readings({
    cpu,
    dated,
    memory,
    device,
    strain,
}: {
    readonly strain: Strain | undefined;
    readonly dated: string | undefined;
    readonly cpu: Series | undefined;
    readonly memory: Series | undefined;
    readonly device: Device;
}): ReactElement {
    const machines = servedOf(device.machines);
    const disk = cpu?.disk?.free ?? servedOf(device.diskFree);
    return (
        <>
            <div className="readings">
                {cpu && cpu.bars.length > 0 ? (
                    <Spark cpu dated={dated} series={cpu} strain={strain} />
                ) : null}
                {memory && memory.max > 0 && memory.bars.length > 0 ? (
                    <Spark cpu={false} dated={dated} series={memory} />
                ) : null}
            </div>

            <div className="room-info">
                {disk === undefined ? null : (
                    <span title={`${gb(disk)} disk space available`}>
                        <Icon name="disk" />
                        {gb(disk)} free
                    </span>
                )}
                {machines === undefined ? null : (
                    <span
                        aria-label={plural(machines.length, 'machine')}
                        title={machines.map((one) => one.name).join(', ') || 'No machines'}
                    >
                        <Icon name="host" />
                        {machines.length}
                    </span>
                )}
            </div>
        </>
    );
}

function memoryFree(room: Room, free: number | undefined): string | undefined {
    return room.free ?? (free === undefined ? undefined : `${gb(free)} memory free`);
}

function RoomHead({
    dated,
    device,
    room,
    said,
}: {
    readonly dated: string | undefined;
    readonly device: Device;
    readonly room: Room;
    readonly said: string | undefined;
}): ReactElement {
    const quiet = room.stale || said === undefined;
    return (
        <div className="hd">
            <b title={room.measured ? `${room.name} · ${room.vitals}` : room.name}>{room.name}</b>
            <Dot tone={room.stale || device.reach !== 'ok' ? 'off' : 'ok'} />
            <span className="sp" />
            <span className={quiet ? 't3' : 'mono'}>{said ?? dated ?? '—'}</span>
        </div>
    );
}

// invariant: a device that does not answer is one line: its name and since when.
function RoomCard({
    device,
    open,
    room,
    unread,
}: {
    readonly open: (route: Route) => void;
    readonly room: Room;
    readonly device: Device;
    readonly unread: (id: string, is: boolean) => void;
}): ReactElement {
    const { cpu, memory, free, strain } = useActivity(room.id);
    const said = memoryFree(room, free);
    const { clock } = usePage();
    const dated =
        said === undefined && latest(memory) === undefined
            ? lastReadOf(memory, clock())
            : undefined;
    const lacks = said === undefined && dated === undefined;
    useEffect(() => {
        unread(room.id, lacks);
        return () => {
            unread(room.id, false);
        };
    }, [lacks, room.id, unread]);
    const go = (): void => {
        open({ machine: room.id, page: 'machine', tab: 'overview' });
    };
    return (
        <div
            aria-label={room.stale || lacks ? room.label : `${room.name}: ${said ?? dated ?? ''}`}
            className={room.stale ? 'capc stale' : 'capc'}
            onClick={go}
            onKeyDown={onEnter(go)}
            role="link"
            tabIndex={0}
        >
            <RoomHead dated={dated} device={device} room={room} said={said} />
            {room.stale ? null : (
                <Readings cpu={cpu} dated={dated} device={device} memory={memory} strain={strain} />
            )}
            {room.measured && !room.stale ? (
                <ShareBar kept={room.kept} parts={room.segments} size="xl" />
            ) : null}
        </div>
    );
}

// value: the devices whose free memory no read gave, as their cards say it, for the page to say why once.
function useUnread() {
    const [ids, setIds] = useState<readonly string[]>([]);
    const unread = useCallback((id: string, is: boolean) => {
        setIds((was) =>
            was.includes(id) === is ? was : is ? [...was, id] : was.filter((one) => one !== id),
        );
    }, []);
    return { some: ids.length > 0, unread };
}

export function Rooms({
    devices,
    open,
    operations,
}: {
    readonly devices: readonly Device[];
    readonly open: (route: Route) => void;
    readonly operations: readonly Operation[];
}): ReactElement {
    const { some, unread } = useUnread();
    return (
        <Section
            action={
                <button
                    aria-label="See devices"
                    className="nx"
                    onClick={() => {
                        open({ page: 'devices' });
                    }}
                    type="button"
                >
                    <Icon name="chev" />
                </button>
            }
            bare
            title="Devices"
        >
            <div className="caps">
                {devices.map((device) => (
                    <RoomCard
                        device={device}
                        key={device.id}
                        open={open}
                        room={roomOf(device, operations)}
                        unread={unread}
                    />
                ))}
            </div>
            {some ? <p className="t3 small">— No reading of free memory.</p> : null}
        </Section>
    );
}
