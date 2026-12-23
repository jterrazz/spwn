import { PageHead, Section } from '@spwn/components/graphite';
import { useMemo } from 'react';
import type { ReactElement } from 'react';

import type {
    Device,
    JournalEntry,
    LibraryEntry,
    MachineChecks,
    Need,
} from '../../../../../application/fleet/model.ts';
import { isUnserved, servedOf } from '../../../../../application/fleet/read.ts';
import type { Read, Served } from '../../../../../application/fleet/read.ts';
import { needsNamed } from '../../../../../application/fleet/said.ts';
import { agedOf, useNow } from '../../parts/aged.ts';
import { Ghost } from '../../parts/ghost.tsx';
import { useLacking } from '../../parts/older.tsx';
import { Refusal } from '../../parts/refused.tsx';
import { Unread } from '../../parts/unread.tsx';
import { Bones } from '../../parts/wait.tsx';
import { usePage, useRead } from '../../shell/context.tsx';
import { useAct, usePost } from './acting.ts';
import { Spawn, Summary } from './blocks.tsx';
import { GoneLine, Later, NeedLine, useGone } from './needs.tsx';
import type { Around } from './needs.tsx';
import { everyOne, rulesTile, served, valueOf, verdictAge } from './post.ts';
import { Rooms } from './rooms.tsx';
import { Recent, Start, startersOf } from './start.tsx';
import { Unchecked } from './untracked.tsx';

function useNeeds(library: readonly LibraryEntry[]): Read<readonly Need[]> {
    const { fleet } = usePage();
    const read = useRead(fleet.needs);
    return useMemo(
        () => (read.kind === 'read' ? { ...read, value: needsNamed(read.value, library) } : read),
        [library, read],
    );
}

function namesOf(devices: readonly Device[]): Readonly<Record<string, string>> {
    const named: Record<string, string> = {};
    for (const device of devices) {
        named[device.id] = device.name;
        for (const machine of servedOf(device.machines) ?? []) {
            named[machine.id] = machine.name;
        }
    }
    return named;
}

function NeedsUnread({ needs }: { readonly needs: Read<readonly Need[]> }): ReactElement {
    return (
        <Section title="Needs you">
            {needs.kind === 'unread' ? (
                <Unread read={needs} said={needs.said} />
            ) : (
                <div className="row" />
            )}
        </Section>
    );
}

// invariant: the needs band says only what was read: bones while waiting, the engine's sentence when it could not be
// read, then the now band, or the calm when nothing needs the owner now and nothing was just met.
function Needs({
    all,
    around,
    checked,
    verified,
    needs,
    now,
}: {
    readonly all: number;
    readonly around: Around;
    readonly checked: string;
    readonly verified: boolean;
    readonly needs: Read<readonly Need[]>;
    readonly now: number;
}): ReactElement {
    const list = valueOf(needs);
    const present = useMemo(() => list?.filter((one) => one.band === 'now'), [list]);
    const gone = useGone(present);
    const stamp = agedOf(needs, now);
    if (needs.kind !== 'read') {
        return <NeedsUnread needs={needs} />;
    }
    const nowBand = present ?? [];
    if (nowBand.length === 0 && gone.length === 0) {
        const later = <Later around={around} needs={needs.value} />;
        return (
            <section aria-label="Needs you" className="sx calm">
                <div className="calmart">
                    {verified ? <Ghost pose="sleep" size={120} /> : null}
                    <p className="verdict">{verified ? inOrder(all) : 'Review checks'}</p>
                    <span className="t3">{checked}</span>
                </div>
                {needs.value.some((one) => one.band !== 'now') ? (
                    <div className="blk">{later}</div>
                ) : null}
            </section>
        );
    }
    return (
        <Section
            description={stamp}
            title={nowBand.length > 0 ? `Needs you · ${String(nowBand.length)}` : 'Needs you'}
        >
            {gone.map((need) => (
                <GoneLine around={around} key={`gone-${need.id}`} need={need} />
            ))}
            {nowBand.map((need) => (
                <NeedLine around={around} key={need.id} need={need} />
            ))}
            <Later around={around} needs={needs.value} />
        </Section>
    );
}

// value: the verdict of a fleet in order, counted in words: one machine is not "all 1".
export function inOrder(all: number): string {
    if (all === 0) {
        return 'Nothing to check yet';
    }
    return all === 1 ? 'Your machine is in order' : `All ${String(all)} in order`;
}

function current<T>(read: Read<T>) {
    return read.kind === 'read' && !read.kept ? read.value : undefined;
}

function firstMac(all: number, unchecked: readonly MachineChecks[] | undefined) {
    return all === 1 && unchecked?.[0]?.machinefile === '';
}

function statusOf(
    results: Read<Served<readonly MachineChecks[]>>,
    needs: Read<readonly Need[]>,
    devices: Extract<Read<readonly Device[]>, { kind: 'read' }>,
    all: number,
) {
    const health = current(results);
    const rows = isUnserved(health) ? undefined : health;
    const complete =
        !devices.kept &&
        all > 0 &&
        current(needs)?.length === 0 &&
        rows?.length === all &&
        Object.keys(namesOf(devices.value)).every((id) => rows.some((row) => row.machine === id));
    const verified =
        complete &&
        rows.every(
            (row) => row.checks.length > 0 && row.checks.every((check) => check.state === 'pass'),
        );
    const unchecked = complete && rows.every((row) => row.checks.length === 0) ? rows : undefined;
    return { unchecked, first: firstMac(all, unchecked), verified };
}

function checkedOf(
    health: Served<readonly MachineChecks[]> | undefined,
    needs: Read<readonly Need[]>,
    now: number,
): string {
    return isUnserved(health) ? 'No check is read yet' : verdictAge(health, needs, now);
}

export function CommandPost(): ReactElement {
    const { fleet, open } = usePage();
    const { view, devices } = usePost();
    const { act, refused } = useAct(view);
    const needs = useNeeds(view.library);
    const results = useRead(fleet.health);
    const ruled = useRead(fleet.rules);
    const journal = served(useRead(fleet.journal));
    const now = useNow();
    const memory = useLacking();
    if (devices.kind !== 'read') {
        return <Waiting devices={devices} />;
    }
    const all = everyOne(view.devices);
    const { unchecked, first, verified } = statusOf(results, needs, devices, all);
    const rooms = (
        <Rooms
            devices={view.devices}
            lacking={memory.lacking}
            open={open}
            operations={view.operations}
        />
    );
    const around: Around = { act, names: namesOf(view.devices), open, operations: view.operations };
    return (
        <>
            <PageHead title="Command post" />
            <Refusal refused={refused} />
            {unchecked === undefined ? (
                <Needs
                    all={all}
                    around={around}
                    checked={checkedOf(valueOf(results), needs, now)}
                    needs={needs}
                    now={now}
                    verified={verified}
                />
            ) : (
                <Unchecked
                    health={unchecked}
                    rules={rulesTile(served(ruled), journal, now)}
                    started={first && startersOf(view.library).length > 0}
                />
            )}
            {unchecked ? null : (
                <Summary
                    health={results}
                    journal={journal}
                    memoryless={memory.some}
                    now={now}
                    open={open}
                    rules={ruled}
                />
            )}
            {first ? <Start library={view.library} /> : null}
            {first ? <FirstLook entries={journal} now={now} rooms={rooms} /> : rooms}
            {unchecked ? null : <Spawn library={view.library} open={open} />}
        </>
    );
}

function FirstLook({
    entries,
    now,
    rooms,
}: {
    readonly entries: readonly JournalEntry[] | undefined;
    readonly now: number;
    readonly rooms: ReactElement;
}): ReactElement {
    return (
        <div className="first-look">
            {rooms}
            {entries === undefined ? null : <Recent entries={entries} now={now} />}
        </div>
    );
}

function Waiting({ devices }: Pick<ReturnType<typeof usePost>, 'devices'>): ReactElement {
    return (
        <>
            <PageHead title="Command post" />
            {devices.kind === 'unread' ? <Unread said={devices.said} /> : <Bones />}
        </>
    );
}
