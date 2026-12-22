import { Dot, Section, ShareBar } from '@spwn/components/graphite';
import { useCallback, useEffect, useState } from 'react';
import type { ReactElement } from 'react';

import type { Device, Operation, Series } from '../../../../../application/fleet/model.ts';
import { servedOf } from '../../../../../application/fleet/read.ts';
import { gb, plural } from '../../../../../application/fleet/said.ts';
import type { Route } from '../../../../../application/routes/route.ts';
import type { Strain } from '../../parts/activity.ts';
import { Icon } from '../../parts/icons.tsx';
import { useActivity } from '../../parts/readings.ts';
import { onEnter } from './linked.ts';
import { roomOf } from './post.ts';
import type { Room } from './post.ts';
import { Spark } from './spark.tsx';

function Readings({
    cpu,
    memory,
    device,
    strain,
}: {
    readonly strain: Strain | undefined;
    readonly cpu: Series | undefined;
    readonly memory: Series | undefined;
    readonly device: Device;
}): ReactElement {
    const machines = servedOf(device.machines);
    const disk = cpu?.disk?.free ?? servedOf(device.diskFree);
    return (
        <>
            <div className="readings">
                {cpu && cpu.bars.length > 0 ? <Spark cpu series={cpu} strain={strain} /> : null}
                {memory && memory.max > 0 && memory.bars.length > 0 ? (
                    <Spark cpu={false} series={memory} />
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
    device,
    room,
    said,
}: {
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
            <span
                className={quiet ? 't3' : 'mono'}
                title={said === undefined ? 'Free memory: unknown' : undefined}
            >
                {said ?? '—'}
            </span>
        </div>
    );
}

// invariant: a device that does not answer is one line: its name and since when.
function RoomCard({
    device,
    open,
    room,
    lacking,
}: {
    readonly open: (route: Route) => void;
    readonly room: Room;
    readonly device: Device;
    readonly lacking: (id: string, is: boolean) => void;
}): ReactElement {
    const { cpu, memory, free, older, strain } = useActivity(room.id);
    const said = memoryFree(room, free);
    const lacks = said === undefined;
    useEffect(() => {
        lacking(room.id, lacks && older);
        return () => {
            lacking(room.id, false);
        };
    }, [lacking, lacks, older, room.id]);
    const go = (): void => {
        open({ machine: room.id, page: 'machine', tab: 'overview' });
    };
    return (
        <div
            aria-label={room.stale || lacks ? room.label : `${room.name}: ${said}`}
            className={room.stale ? 'capc stale' : 'capc'}
            onClick={go}
            onKeyDown={onEnter(go)}
            role="link"
            tabIndex={0}
        >
            <RoomHead device={device} room={room} said={said} />
            {room.stale ? null : (
                <Readings cpu={cpu} device={device} memory={memory} strain={strain} />
            )}
            {room.measured && !room.stale ? (
                <ShareBar kept={room.kept} parts={room.segments} size="xl" />
            ) : null}
        </div>
    );
}

// value: the devices whose free memory this Spwn is too old to give, for the page to say so once.
export function useLacking() {
    const [ids, setIds] = useState<readonly string[]>([]);
    const lacking = useCallback((id: string, is: boolean) => {
        setIds((was) =>
            was.includes(id) === is ? was : is ? [...was, id] : was.filter((one) => one !== id),
        );
    }, []);
    return { some: ids.length > 0, lacking };
}

export function Rooms({
    devices,
    open,
    operations,
    lacking,
}: {
    readonly devices: readonly Device[];
    readonly open: (route: Route) => void;
    readonly operations: readonly Operation[];
    readonly lacking: (id: string, is: boolean) => void;
}): ReactElement {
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
                        lacking={lacking}
                        open={open}
                        room={roomOf(device, operations)}
                    />
                ))}
            </div>
        </Section>
    );
}
