import { useEffect, useMemo, useState } from 'react';

import type {
    Call,
    Device,
    LibraryEntry,
    MachineChecks,
    Metric,
    Operation,
    Series,
} from '../../../../../application/fleet/model.ts';
import { servedOf } from '../../../../../application/fleet/read.ts';
import type { Read, Served } from '../../../../../application/fleet/read.ts';
import { needsNamed } from '../../../../../application/fleet/said.ts';
import type { View } from '../../../../../application/fleet/viewed.ts';
import { historyOf, observed } from '../../parts/activity.ts';
import { agedOf, useNow } from '../../parts/aged.ts';
import { useRefused } from '../../parts/refused.tsx';
import type { Refused } from '../../parts/refused.tsx';
import { usePerform } from '../../parts/review.ts';
import { usePage, useRead } from '../../shell/context.tsx';
import type { Seen } from './seen.ts';

const METRICS: readonly Metric[] = ['cpu', 'memory'];

function valueOf<T>(read: Read<T>): T | undefined {
    return read.kind === 'read' ? read.value : undefined;
}

// value: the usage series of every machine shown, followed while the page shows, by `id:metric`; a series the source
// value: does not serve is left out, and its meter draws unmeasured.
type Usage = ReadonlyMap<string, Read<Served<Series>>>;

function useUsage(ids: readonly string[]): Usage {
    const { fleet } = usePage();
    const [series, setSeries] = useState<Usage>(new Map());
    const key = ids.map((id) => encodeURIComponent(id)).join('/');
    useEffect(() => {
        const places = key.split('/').map((id) => decodeURIComponent(id));
        const stops = places
            .filter((id) => id !== '')
            .flatMap((id) =>
                METRICS.map((metric) =>
                    historyOf(fleet, { id, metric })((read) => {
                        setSeries((before) => new Map(before).set(`${id}:${metric}`, read));
                    }),
                ),
            );
        return () => {
            for (const stop of stops) {
                stop();
            }
        };
    }, [fleet, key]);
    return series;
}

// value: when the Checks column was read, once it is old enough to need its date and has a result to date.
function checkedOf(
    health: Read<Served<readonly MachineChecks[]>>,
    now: number,
): string | undefined {
    const listed = health.kind === 'read' ? (servedOf(health.value) ?? []) : [];
    const date = agedOf(health, now);
    return date === undefined || listed.every((one) => one.checks.length === 0)
        ? undefined
        : `Checks ${date}`;
}

export type Fleetwide = {
    readonly checked: string | undefined;
    readonly devices: Read<readonly Device[]>;
    readonly seen: Seen;
    readonly view: View;
};

// value: what the Machines page and a device's Machines tab read: the devices with their machines, the checks, the
// value: Library's names, the operations running and each machine's usage.
export function useFleetwide(): Fleetwide {
    const { fleet } = usePage();
    const devices = useRead(fleet.devices);
    const health = useRead<Served<readonly MachineChecks[]>>(fleet.health);
    const library = useRead<readonly LibraryEntry[]>(fleet.library);
    const needs = useRead(fleet.needs);
    const operations = useRead<readonly Operation[]>(fleet.operations);
    const known = useMemo(() => valueOf(devices) ?? [], [devices]);
    const ids = useMemo(
        () =>
            known.flatMap((device) => [
                device.id,
                ...(servedOf(device.machines) ?? []).map((machine) => machine.id),
            ]),
        [known],
    );
    const usage = useUsage(ids);
    const now = useNow();
    return useMemo(() => {
        const seen: Seen = {
            devices: known,
            health: valueOf(health),
            library: valueOf(library) ?? [],
            needs: needsNamed(valueOf(needs) ?? [], valueOf(library) ?? [], valueOf(health)),
            now,
            operations: valueOf(operations) ?? [],
            // invariant: freshness is judged each time the page is drawn, never once at the answer.
            usage: (id, metric) =>
                observed(usage.get(`${id}:${metric}`) ?? { kind: 'waiting' }, now),
        };
        const view: View = {
            devices: known,
            library: seen.library,
            now,
            operations: seen.operations,
            usual: fleet.usual,
        };
        return { checked: checkedOf(health, now), devices, seen, view };
    }, [devices, known, health, library, needs, operations, usage, now, fleet]);
}

// value: an act asked of the owner: `confirmed` is told once he said yes, before the act runs.
export type Acting = {
    readonly act: (call: Call, confirmed?: () => void) => void;
    readonly refused: Refused | undefined;
};

// invariant: every act is confirmed through the Ask port first and runs only when its command line is
// formed; a finished act is said in the live region, and a refusal stays in place in the engine's sentence. A press
// begins the act as a work kept until it settles, and a work that throws is said in place as a refusal.
export function useActing(view: View): Acting {
    const { refuse, refused } = useRefused();
    const act = usePerform(usePage(), view, refuse);
    return { act, refused };
}
