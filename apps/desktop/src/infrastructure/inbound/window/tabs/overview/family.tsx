import { Button, Dot, Row, RowText, Section } from '@spwn/components/graphite';
import { useMemo } from 'react';
import type { ReactElement } from 'react';

import { madeBy } from '../../../../../application/fleet/family.ts';
import type { JournalEntry, Machine } from '../../../../../application/fleet/model.ts';
import { servedOf } from '../../../../../application/fleet/read.ts';
import type { Follow } from '../../../../../application/fleet/read.ts';
import { askedBy, askingTone, machineState } from '../../../../../application/fleet/rules.ts';
import { giversOf, grantedSaid, shutSaid } from '../../../../../application/fleet/scoped.ts';
import { followedName } from '../../pages/library/title.ts';
import { valueOf } from '../../pages/machine/acting.ts';
import { failingOf } from '../../pages/machine/machine.ts';
import type { Seat } from '../../pages/machine/machine.ts';
import { Icon } from '../../parts/icons.tsx';
import { Recorded } from '../../parts/recorded.tsx';
import { Worded } from '../../parts/worded.tsx';
import { usePage, useRead } from '../../shell/context.tsx';
import { didOf } from './did.ts';

const UNASKED: Follow<never> = () => () => undefined;

// value: the one line that says where a right comes from and how to change it. Nothing else here knows of a file.
function useGiver(file: string | undefined): string {
    const { composing, library } = usePage().fleet;
    const files = valueOf(useRead(library)) ?? [];
    const made = useRead(
        useMemo(
            () => (file === undefined ? undefined : composing?.of(file)) ?? UNASKED,
            [composing, file],
        ),
    );
    const names = made.kind === 'read' ? giversOf(made.value) : [];
    const gives =
        names.length === 0
            ? 'Its Machinefile gives this.'
            : `Given by ${names.map((one) => followedName(one, files)).join(' and ')}.`;
    return `${gives} To change it, edit the file, then review and apply it.`;
}

// value: what the owner let this machine ask of Spwn, whether it is protected, and why it cannot ask now. Nothing is
// value: said of a machine given nothing.
function Granted({ machine }: { readonly machine: Machine }): null | ReactElement {
    const { composing } = usePage().fleet;
    const { id } = machine;
    const read = useRead(useMemo(() => composing?.granted(id) ?? UNASKED, [composing, id]));
    const said = read.kind === 'read' ? grantedSaid(read.value) : [];
    const shut = read.kind === 'read' ? shutSaid(read.value) : undefined;
    const from = useGiver(said.length === 0 ? undefined : servedOf(machine.machinefile));
    return said.length === 0 ? null : (
        <Section description={from} title="What it may do">
            {said.map(({ detail, title }) => (
                <div className="row two given" key={detail}>
                    <Icon name={title.startsWith('Protected') ? 'lock' : 'key'} />
                    <RowText detail={detail} title={title} />
                </div>
            ))}
            {shut === undefined ? null : (
                <div className="row two given">
                    <span className="shut">
                        <Dot tone="warn" />
                    </span>
                    <RowText detail={<Worded said={shut.detail} />} title={shut.title} />
                </div>
            )}
        </Section>
    );
}

function useOpened(): (machine: string) => void {
    const { open } = usePage();
    return (machine) => {
        open({ machine, page: 'machine', tab: 'overview' });
    };
}

function Made({
    machines,
    seat,
}: {
    readonly machines: readonly Machine[];
    readonly seat: Seat;
}): ReactElement {
    const opened = useOpened();
    const { fleet } = usePage();
    const needs = valueOf(useRead(fleet.needs));
    const health = valueOf(useRead(fleet.health));
    return (
        <Section title="Machines it made">
            {machines.map((one) => {
                const state = machineState(one, seat.device);
                const asks = askedBy(needs, one.id, failingOf(health, one.id) > 0);
                return (
                    <Row
                        key={one.id}
                        open={() => {
                            opened(one.id);
                        }}
                    >
                        <Dot tone={askingTone(state, asks !== undefined)} />
                        <RowText title={one.name} />
                        <span className="sp" />
                        <span className="t3">{state.label}</span>
                    </Row>
                );
            })}
        </Section>
    );
}

// value: how many lines of what it did its page shows.
const LATEST = 5;

function Did({
    entries,
    machine,
    now,
}: {
    readonly entries: readonly JournalEntry[];
    readonly machine: Machine;
    readonly now: number;
}): null | ReactElement {
    const { open } = usePage();
    const { days, more } = didOf(entries, machine, now, LATEST);
    return days.length === 0 ? null : (
        <Section
            action={
                more ? (
                    <Button
                        press={() => {
                            open({ page: 'journal', query: { machine: machine.id } });
                        }}
                        small
                        weight="quiet"
                    >
                        All in Journal
                    </Button>
                ) : undefined
            }
            title="What it did"
        >
            {days.flatMap((day) => [
                <div className="day" key={day.title}>
                    {day.title}
                </div>,
                ...day.rows.map(({ again, entry }) => (
                    <Recorded
                        again={again}
                        entry={entry}
                        key={`${(again.at(-1) ?? entry).at}${entry.who}`}
                        now={now}
                        told="its"
                    />
                )),
            ])}
        </Section>
    );
}

// value: what a machine may do, what it made and what it did; nothing for a machine with none of these.
export function Family({
    seat,
}: {
    readonly seat: Extract<Seat, { kind: 'machine' }>;
}): ReactElement {
    const { clock, fleet } = usePage();
    const { device, machine } = seat;
    const kept = valueOf(useRead(fleet.journal));
    const entries = (kept === undefined ? undefined : servedOf(kept)) ?? [];
    const machines = servedOf(device.machines) ?? [];
    const made = madeBy(machines, machine.id);
    const now = clock();
    return (
        <>
            <Granted machine={machine} />
            {made.length === 0 ? null : <Made machines={made} seat={seat} />}
            <Did entries={entries} machine={machine} now={now} />
        </>
    );
}
