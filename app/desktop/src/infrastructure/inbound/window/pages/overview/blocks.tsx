import { Button, Dot, Section, ShareBar } from '@spwn/components/graphite';
import type { ReactElement } from 'react';

import type {
    Device,
    JournalEntry,
    LibraryEntry,
    MachineChecks,
    Operation,
    Rules,
    Series,
} from '../../../../../application/fleet/model.ts';
import type { Served } from '../../../../../application/fleet/read.ts';
import { servedOf } from '../../../../../application/fleet/read.ts';
import { gb, plural } from '../../../../../application/fleet/said.ts';
import type { Route } from '../../../../../application/routes/route.ts';
import { useOverlays } from '../../overlays/overlaid.tsx';
import { latest, threshold } from '../../parts/activity.ts';
import { Icon } from '../../parts/icons.tsx';
import { useActivity } from '../../parts/readings.ts';
import { onEnter } from './linked.ts';
import { checksTile, jobsOf, machinesLabel, roomOf, rulesTile } from './post.ts';
import type { Job, Room } from './post.ts';
import { SummaryTile } from './tiles.tsx';

function Spark({ series, cpu }: { readonly series: Series; readonly cpu: boolean }): ReactElement {
    const value = latest(series);
    return (
        <div className="reading">
            <span>{cpu ? 'Load' : 'Memory'}</span>
            <b>
                {value === undefined
                    ? 'Unavailable'
                    : cpu
                      ? `${String(Math.round(value))}%`
                      : `${Math.round((value / series.max) * 100)}%`}
            </b>
            <div aria-hidden="true" className="spark">
                {series.bars.map((bar, i) => (
                    <i
                        className={cpu && bar > threshold(series) ? 'hi' : undefined}
                        key={i}
                        style={{
                            height:
                                series.gaps?.includes(i) === true
                                    ? 0
                                    : `${String(Math.max(4, (bar / series.max) * 100))}%`,
                        }}
                    />
                ))}
            </div>
        </div>
    );
}

function Readings({
    cpu,
    memory,
    device,
}: {
    readonly cpu: Series | undefined;
    readonly memory: Series | undefined;
    readonly device: Device;
}): ReactElement {
    const machines = servedOf(device.machines);
    const disk = cpu?.disk?.free ?? servedOf(device.diskFree);
    return (
        <>
            <div className="readings">
                {cpu && cpu.bars.length > 0 ? <Spark cpu series={cpu} /> : null}
                {memory && memory.bars.length > 0 ? <Spark cpu={false} series={memory} /> : null}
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

function memoryFree(room: Room, free: number | undefined): string {
    return room.measured || free === undefined || room.stale
        ? room.free
        : `${gb(free)} memory free`;
}

function RoomCard({
    device,
    open,
    room,
}: {
    readonly open: (route: Route) => void;
    readonly room: Room;
    readonly device: Device;
}): ReactElement {
    const { cpu, memory, free } = useActivity(room.id);
    const measured = room.measured || free !== undefined;
    const available = memoryFree(room, free);
    const go = (): void => {
        open({ machine: room.id, page: 'machine', tab: 'overview' });
    };
    return (
        <div
            aria-label={room.stale ? room.label : `${room.name}: ${available}`}
            className={room.stale ? 'capc stale' : 'capc'}
            onClick={go}
            onKeyDown={onEnter(go)}
            role="link"
            tabIndex={0}
        >
            <div className="hd">
                <b title={room.measured ? room.vitals : room.name}>{room.name}</b>
                <Dot tone={room.stale || device.reach !== 'ok' ? 'off' : 'ok'} />
                <span className="sp" />
                <span className={`${measured ? 'mono' : 't3'}${room.stale ? ' t3' : ''}`}>
                    {available}
                </span>
            </div>
            {room.stale ? null : <Readings cpu={cpu} device={device} memory={memory} />}
            {room.measured ? <ShareBar kept={room.kept} parts={room.segments} size="xl" /> : null}
        </div>
    );
}

function JobCard({
    job,
    open,
}: {
    readonly job: Job;
    readonly open: (route: Route) => void;
}): ReactElement {
    const go = (): void => {
        open({ id: job.id, page: 'machinefile' });
    };
    return (
        <div
            aria-label={job.label}
            className="pcard lite"
            onClick={go}
            onKeyDown={onEnter(go)}
            role="link"
            tabIndex={0}
        >
            <span className="htile">
                <Icon name={job.icon} />
            </span>
            <div className="pn">{job.name}</div>
        </div>
    );
}

export function Summary({
    now,
    health,
    journal,
    open,
    rules,
}: {
    readonly health: Served<readonly MachineChecks[]> | undefined;
    readonly now: number;
    readonly journal: readonly JournalEntry[] | undefined;
    readonly open: (route: Route) => void;
    readonly rules: Served<Rules> | undefined;
}): ReactElement {
    return (
        <section aria-label="Health and rules" className="sx">
            <div className="sums">
                <SummaryTile
                    open={() => {
                        open({ page: 'health' });
                    }}
                    tile={checksTile(health)}
                    title="Checks"
                />
                <SummaryTile
                    open={() => {
                        open({ page: 'rules' });
                    }}
                    tile={rulesTile(rules, journal, now)}
                    title="Rules"
                />
            </div>
        </section>
    );
}

export function Rooms({
    all,
    devices,
    open,
    operations,
}: {
    readonly all: number;
    readonly devices: readonly Device[];
    readonly open: (route: Route) => void;
    readonly operations: readonly Operation[];
}): ReactElement {
    return (
        <Section
            action={
                <Button
                    label={machinesLabel(all)}
                    press={() => {
                        open({ page: 'machines', query: {} });
                    }}
                    small
                >
                    Machines
                </Button>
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
                    />
                ))}
            </div>
        </Section>
    );
}

// value: the spawn sheet is lot UI-11's; until it lands, Other… says so in the live region.
export function Spawn({
    library,
    open,
}: {
    readonly library: readonly LibraryEntry[];
    readonly open: (route: Route) => void;
}): ReactElement {
    const overlays = useOverlays();
    if (jobsOf(library).length === 0) {
        return (
            <button
                className="lnk"
                onClick={() => {
                    open({ page: 'library', query: {} });
                }}
                type="button"
            >
                Open the Library
            </button>
        );
    }
    return (
        <Section
            action={
                <Button
                    press={() => {
                        open({ page: 'library', query: {} });
                    }}
                    small
                >
                    Library
                </Button>
            }
            bare
            title="Spawn"
        >
            <div className="pgrid spawn">
                {jobsOf(library).map((job) => (
                    <JobCard job={job} key={job.id} open={open} />
                ))}
                <button
                    className="pcard other"
                    onClick={(event) => {
                        overlays.spawn(undefined, event.currentTarget);
                    }}
                    type="button"
                >
                    <span className="htile">
                        <Icon name="plus" />
                    </span>
                    <span className="pn">Other…</span>
                </button>
            </div>
        </Section>
    );
}
