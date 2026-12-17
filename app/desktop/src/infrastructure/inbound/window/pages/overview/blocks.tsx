import { Button, Dot, Section, ShareBar } from '@spwn/components/graphite';
import type { ReactElement } from 'react';

import type {
    Device,
    JournalEntry,
    LibraryEntry,
    MachineChecks,
    Operation,
    Rules,
} from '../../../../../application/fleet/model.ts';
import type { Served } from '../../../../../application/fleet/read.ts';
import type { Route } from '../../../../../application/routes/route.ts';
import { useOverlays } from '../../overlays/overlaid.tsx';
import { Icon } from '../../parts/icons.tsx';
import { onEnter } from './linked.ts';
import { checksTile, jobsOf, machinesLabel, roomOf, rulesTile } from './post.ts';
import type { Job, Room } from './post.ts';
import { SummaryTile } from './tiles.tsx';

function RoomCard({
    open,
    room,
}: {
    readonly open: (route: Route) => void;
    readonly room: Room;
}): ReactElement {
    const go = (): void => {
        open({ machine: room.id, page: 'machine', tab: 'overview' });
    };
    return (
        <div
            aria-label={room.label}
            className={room.stale ? 'capc stale' : 'capc'}
            onClick={go}
            onKeyDown={onEnter(go)}
            role="link"
            tabIndex={0}
        >
            <div className="hd">
                <b title={room.vitals}>{room.name}</b>
                {room.stale ? <Dot tone="off" /> : null}
                <span className="sp" />
                <span className={`${room.measured ? 'mono' : 't3'}${room.stale ? ' t3' : ''}`}>
                    {room.free}
                </span>
            </div>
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
                    press={() => {
                        open({ page: 'machines', query: {} });
                    }}
                    small
                >
                    {machinesLabel(all)}
                </Button>
            }
            bare
            title="Room on each device"
        >
            <div className="caps">
                {devices.map((device) => (
                    <RoomCard key={device.id} open={open} room={roomOf(device, operations)} />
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
                Nothing to launch yet — open the Library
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
                    Everything in the Library
                </Button>
            }
            bare
            title="Spawn a computer"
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
