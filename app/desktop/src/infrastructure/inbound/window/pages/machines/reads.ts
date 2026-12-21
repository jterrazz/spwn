import { useCallback, useEffect, useMemo, useState } from 'react';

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
import { reviewed } from '../../../../../application/fleet/reviewed.ts';
import type { View } from '../../../../../application/fleet/viewed.ts';
import { useRetry } from '../../parts/wait.tsx';
import { listening, usePage, useRead } from '../../shell/context.tsx';
import type { Seen } from './rows.ts';

const METRICS: readonly Metric[] = ['cpu', 'memory'];

function valueOf<T>(read: Read<T>): T | undefined {
    return read.kind === 'read' ? read.value : undefined;
}

// value: the usage series of every machine shown, followed while the page shows, by `id:metric`; a series the source
// value: does not serve is left out, and its meter draws unmeasured.
function useUsage(ids: readonly string[]): ReadonlyMap<string, Series> {
    const { delayed, fleet } = usePage();
    const [series, setSeries] = useState<ReadonlyMap<string, Series>>(new Map());
    const key = ids.map((id) => encodeURIComponent(id)).join('/');
    useEffect(() => {
        const places = key.split('/').map((id) => decodeURIComponent(id));
        const stops = places
            .filter((id) => id !== '')
            .flatMap((id) =>
                METRICS.map((metric) =>
                    listening(
                        fleet.usage(id, metric, '1h'),
                        (read) => {
                            const value =
                                read.kind === 'read' && !read.kept
                                    ? servedOf(read.value)
                                    : undefined;
                            setSeries((before) => {
                                const next = new Map(before);
                                if (value === undefined) {
                                    next.delete(`${id}:${metric}`);
                                } else {
                                    next.set(`${id}:${metric}`, value);
                                }
                                return next;
                            });
                        },
                        delayed,
                    ),
                ),
            );
        return () => {
            for (const stop of stops) {
                stop();
            }
        };
    }, [delayed, fleet, key]);
    return series;
}

export type Fleetwide = {
    readonly slow: null | React.ReactElement;
    readonly devices: Read<readonly Device[]>;
    readonly seen: Seen;
    readonly view: View;
};

// value: what the Machines page and a device's Machines tab read: the devices with their machines, the checks, the
// value: Library's names, the operations running and each machine's usage.
export function useFleetwide(): Fleetwide {
    const { clock, fleet } = usePage();
    const [devices, slow] = useRetry(fleet.devices);
    const health = useRead<Served<readonly MachineChecks[]>>(fleet.health);
    const library = useRead<readonly LibraryEntry[]>(fleet.library);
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
    const now = clock();
    return useMemo(() => {
        const seen: Seen = {
            devices: known,
            health: valueOf(health),
            library: valueOf(library) ?? [],
            now,
            operations: valueOf(operations) ?? [],
            usage: (id, metric) => usage.get(`${id}:${metric}`),
        };
        const view: View = {
            devices: known,
            library: seen.library,
            now,
            operations: seen.operations,
            usual: fleet.usual,
        };
        return { devices, slow, seen, view };
    }, [slow, devices, known, health, library, operations, usage, now, fleet]);
}

// value: an act asked of the owner: `confirmed` is told once he said yes, before the act runs.
export type Acting = {
    readonly act: (call: Call, confirmed?: () => void) => void;
    readonly refused: string | undefined;
};

// invariant: every act is confirmed through the Ask port first (ADR-023) and runs only when its command line is
// formed; a finished act is said in the live region, and a refusal stays in place in the engine's sentence. A press
// begins the act as a work kept until it settles, and a work that throws is said in place as a refusal.
export function useActing(view: View): Acting {
    const { announce, ask, begin, fleet } = usePage();
    const [refused, setRefused] = useState<string | undefined>();
    const acting = useCallback(
        async (call: Call, confirmed?: () => void): Promise<void> => {
            const asked = await reviewed(call, view, fleet);
            if (asked === undefined) {
                announce('Nothing to apply');
                return;
            }
            const answer = await ask(asked);
            if (answer === undefined || !('line' in asked.command)) {
                return;
            }
            confirmed?.();
            const ran = await fleet.run(asked.call, answer);
            if (ran.kind === 'refused') {
                setRefused(ran.said);
                return;
            }
            setRefused(undefined);
            announce(ran.said);
        },
        [view, fleet, ask, announce],
    );
    const act = useCallback(
        (call: Call, confirmed?: () => void): void => {
            begin(async () => {
                try {
                    await acting(call, confirmed);
                } catch (error) {
                    setRefused(error instanceof Error ? error.message : String(error));
                }
            });
        },
        [begin, acting],
    );
    return { act, refused };
}
