import { Dot, PageHead, Section } from '@spwn/components/graphite';
import { useMemo } from 'react';
import type { ReactElement } from 'react';

import type { Device, MachineChecks, Need } from '../../../../../application/fleet/model.ts';
import { isUnserved, servedOf } from '../../../../../application/fleet/read.ts';
import type { Read, Served } from '../../../../../application/fleet/read.ts';
import { stampOf } from '../../../../../application/fleet/said.ts';
import { Ghost } from '../../parts/ghost.tsx';
import { Bones } from '../../parts/wait.tsx';
import { usePage, useRead } from '../../shell/context.tsx';
import { useAct, usePost } from './acting.ts';
import { Rooms, Spawn, Summary } from './blocks.tsx';
import { GoneLine, Later, NeedLine, useGone } from './needs.tsx';
import type { Around } from './needs.tsx';
import { everyOne, lastCheck, lastChecked, rulesTile, served, valueOf } from './post.ts';
import { Recent, Start } from './start.tsx';
import { Unchecked } from './untracked.tsx';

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

function Unread({ said }: { readonly said: string }): ReactElement {
    return (
        <div className="row">
            <Dot tone="bad" />
            <span className="tx">
                <b>{said}</b>
            </span>
        </div>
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
    if (needs.kind !== 'read') {
        return (
            <Section title="Needs you">
                {needs.kind === 'unread' ? <Unread said={needs.said} /> : <div className="row" />}
            </Section>
        );
    }
    const stamp = stampOf(needs, now);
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

function statusOf(
    results: Read<Served<readonly MachineChecks[]>>,
    needs: Read<readonly Need[]>,
    devices: Extract<Read<readonly Device[]>, { kind: 'read' }>,
    all: number,
) {
    const health = valueOf(results);
    const rows = isUnserved(health) ? undefined : health;
    const none = rows?.every((row) => row.checks.length === 0) === true;
    const verified = (): boolean =>
        all > 0 &&
        !devices.kept &&
        results.kind === 'read' &&
        !results.kept &&
        rows?.length === all &&
        Object.keys(namesOf(devices.value)).every((id) => rows.some((row) => row.machine === id)) &&
        rows.every(
            (row) => row.checks.length > 0 && row.checks.every((check) => check.state === 'pass'),
        ) &&
        needs.kind === 'read' &&
        !needs.kept &&
        needs.value.length === 0;
    const bare = none && needs.kind === 'read' && needs.value.length === 0 && rows !== undefined;
    const first = bare && rows.length === 1 && rows[0]?.machinefile === '' && all === 1;
    return { unchecked: bare ? rows : undefined, first, verified: verified() };
}

export function CommandPost(): ReactElement {
    const { clock, fleet, open } = usePage();
    const { view, devices, slow } = usePost();
    const act = useAct(view);
    const needs = useRead(fleet.needs);
    const results = useRead(fleet.health);
    const health = valueOf(results);
    const rules = valueOf(useRead(fleet.rules));
    const journal = served(useRead(fleet.journal));
    const now = clock();
    if (devices.kind !== 'read' || slow !== null) {
        return <Waiting devices={devices} slow={slow} />;
    }
    const all = everyOne(view.devices);
    const { unchecked, first, verified } = statusOf(results, needs, devices, all);
    const rooms = (
        <Rooms all={all} devices={view.devices} open={open} operations={view.operations} />
    );
    const around: Around = { act, names: namesOf(view.devices), open, operations: view.operations };
    return (
        <>
            <PageHead title="Command post" />
            {unchecked === undefined ? (
                <Needs
                    all={all}
                    around={around}
                    checked={
                        isUnserved(health)
                            ? 'Checks unavailable'
                            : lastChecked(lastCheck(health), now)
                    }
                    needs={needs}
                    now={now}
                    verified={verified}
                />
            ) : (
                <Unchecked health={unchecked} rules={rulesTile(rules, journal, now)} />
            )}
            {unchecked ? null : (
                <Summary health={health} journal={journal} now={now} open={open} rules={rules} />
            )}
            {first ? <Start library={view.library} /> : null}
            {first ? (
                <div className="first-look">
                    {rooms}
                    {journal === undefined ? null : <Recent entries={journal} now={now} />}
                </div>
            ) : (
                rooms
            )}
            {unchecked ? null : <Spawn library={view.library} open={open} />}
        </>
    );
}

function Waiting({
    devices,
    slow,
}: Pick<ReturnType<typeof usePost>, 'devices' | 'slow'>): ReactElement {
    return (
        <>
            <PageHead title="Command post" />
            {slow ?? (devices.kind === 'unread' ? <Unread said={devices.said} /> : <Bones />)}
        </>
    );
}
