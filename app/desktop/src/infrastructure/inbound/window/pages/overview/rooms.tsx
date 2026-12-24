import { Dot, Section, ShareBar } from '@spwn/components/graphite';
import type { ReactElement } from 'react';

import type { Device, Operation, Series } from '../../../../../application/fleet/model.ts';
import { servedOf } from '../../../../../application/fleet/read.ts';
import { askingTone, deviceState } from '../../../../../application/fleet/rules.ts';
import { gb, plural } from '../../../../../application/fleet/said.ts';
import type { Route } from '../../../../../application/routes/route.ts';
import { lastReadOf, latest } from '../../parts/activity.ts';
import type { Strain } from '../../parts/activity.ts';
import { useNow } from '../../parts/aged.ts';
import { OVER } from '../../parts/given.ts';
import { Icon } from '../../parts/icons.tsx';
import { Older } from '../../parts/older.tsx';
import { identified, useActivity } from '../../parts/readings.ts';
import { usePage, useRead } from '../../shell/context.tsx';
import { onEnter } from './linked.ts';
import { roomOf } from './post.ts';
import type { Room } from './post.ts';
import { Spark } from './spark.tsx';

function Given({ room }: { readonly room: Room }): ReactElement {
    return (
        <>
            {room.given === undefined ? null : (
                <span title="Memory given to the machines that run">{room.given}</span>
            )}
            {room.over === true ? <span className="beyond">{OVER}</span> : null}
        </>
    );
}

type Measured = {
    readonly strain: Strain | undefined;
    readonly dated: string | undefined;
    readonly cpu: Series | undefined;
    readonly memory: Series | undefined;
    readonly older: boolean;
};

function Sparks({ cpu, dated, memory, older, strain }: Measured): ReactElement {
    return (
        <>
            {older ? <Older /> : null}
            <div className="readings">
                {cpu && cpu.bars.length > 0 ? (
                    <Spark cpu dated={dated} series={cpu} strain={strain} />
                ) : null}
                {memory && memory.max > 0 && memory.bars.length > 0 ? (
                    <Spark cpu={false} dated={dated} series={memory} />
                ) : null}
            </div>
        </>
    );
}

function Readings({
    cpu,
    dated,
    memory,
    device,
    older,
    room,
    strain,
}: Measured & {
    readonly room: Room;
    readonly device: Device;
}): ReactElement {
    const machines = servedOf(device.machines);
    const disk = cpu?.disk?.free ?? servedOf(device.diskFree);
    return (
        <>
            <Sparks cpu={cpu} dated={dated} memory={memory} older={older} strain={strain} />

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
                <Given room={room} />
            </div>
        </>
    );
}

function memoryFree(room: Room, free: number | undefined): string | undefined {
    return room.free ?? (free === undefined ? undefined : `${gb(free)} memory free`);
}

function RoomHead({
    asks,
    dated,
    device,
    room,
    said,
}: {
    readonly asks: boolean;
    readonly dated: string | undefined;
    readonly device: Device;
    readonly room: Room;
    readonly said: string | undefined;
}): ReactElement {
    const quiet = room.stale || said === undefined;
    return (
        <div className="hd">
            <b title={room.measured ? `${room.name} · ${room.vitals}` : room.name}>{room.name}</b>
            <Dot tone={room.stale ? 'off' : askingTone(deviceState(device), asks)} />
            <span className="sp" />
            <span
                className={quiet ? 't3' : 'mono'}
                title={
                    said === undefined && dated === undefined ? 'Free memory: unknown' : undefined
                }
            >
                {said ?? dated ?? '—'}
            </span>
        </div>
    );
}

// invariant: a bar with nothing given on it says nothing, so it is not drawn.
function drawsBar({ kept, segments, stale }: Room): boolean {
    return !stale && (segments.length > 0 || kept !== undefined);
}

// invariant: a device that does not answer is one line: its name and since when.
function RoomCard({
    asks,
    device,
    open,
    room,
}: {
    readonly asks: boolean;
    readonly open: (route: Route) => void;
    readonly room: Room;
    readonly device: Device;
}): ReactElement {
    const { cpu, memory, free, older, strain } = useActivity(room.id);
    const said = memoryFree(room, free);
    const { clock } = usePage();
    const dated =
        said === undefined && latest(memory) === undefined
            ? lastReadOf(memory, clock())
            : undefined;
    const lacks = said === undefined && dated === undefined;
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
            <RoomHead asks={asks} dated={dated} device={device} room={room} said={said} />
            {room.stale ? null : (
                <Readings
                    cpu={cpu}
                    dated={dated}
                    device={device}
                    memory={memory}
                    older={older && lacks}
                    room={room}
                    strain={strain}
                />
            )}
            {drawsBar(room) ? <ShareBar kept={room.kept} parts={room.segments} size="xl" /> : null}
        </div>
    );
}

export function Rooms({
    asks,
    open,
    view,
}: {
    readonly asks: (id: string) => boolean;
    readonly open: (route: Route) => void;
    readonly view: {
        readonly devices: readonly Device[];
        readonly operations: readonly Operation[];
    };
}): ReactElement {
    const { fleet } = usePage();
    const info = useRead(fleet.device);
    const now = useNow();
    const devices = view.devices.map((device) => identified(device, info, now));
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
                        asks={asks(device.id)}
                        device={device}
                        key={device.id}
                        open={open}
                        room={roomOf(device, view.operations)}
                    />
                ))}
            </div>
        </Section>
    );
}
