import { useEffect, useState } from 'react';
import type { ReactElement, ReactNode } from 'react';

import type { CreationDefaults, Fleet } from '../../../../application/fleet/gateway.ts';
import type { LibraryEntry, ThisDevice } from '../../../../application/fleet/model.ts';
import { servedOf } from '../../../../application/fleet/read.ts';
import { Plan } from './listing.tsx';
import type { Spawning } from './spawn.tsx';
import type { PlanLine } from './spawning.ts';

const fields = [
    ['image', 'Image'],
    ['cpus', 'CPUs'],
    ['memory', 'Memory'],
    ['disk', 'Disk'],
] as const;

// invariant: the computer's installed memory is not a measurement of free memory.
export function Hardware({ follow }: { readonly follow: Fleet['device'] }): ReactNode {
    const [device, setDevice] = useState<ThisDevice>();
    useEffect(
        () =>
            follow((read) => {
                setDevice(read.kind === 'read' && !read.kept ? read.value : undefined);
            }),
        [follow],
    );
    if (device === undefined) {
        return null;
    }
    const { chip, cores, memoryBytes } = device;
    const memory =
        memoryBytes === undefined
            ? undefined
            : `${String(memoryBytes / 1024 ** 3)} GiB total memory`;
    const cpu = cores === undefined ? undefined : `${String(cores)} cores`;
    const label = [chip, cpu, memory].filter(Boolean).join(' · ');
    return label ? <span className="hint">{label}</span> : null;
}

function useDefaults(sheet: Spawning, entry: LibraryEntry) {
    const [read, setRead] = useState<CreationDefaults>({});
    const { defaults } = sheet;
    useEffect(() => {
        if (entry.kind !== 'machinefile') {
            return;
        }
        return defaults?.(entry.id)((answer) => {
            if (answer.kind === 'read') {
                setRead(answer.value);
            }
        });
    }, [entry, defaults]);
    const known: CreationDefaults = { ...read };
    const memory = servedOf(entry.memory);
    const disk = servedOf(entry.disk);
    if (memory !== undefined) {
        known.memory = `${String(memory)}G`;
    }
    if (disk !== undefined) {
        known.disk = `${String(disk)}G`;
    }
    if (entry.kind === 'image') {
        known.image = entry.id.split('/').at(-1) ?? entry.id;
    }

    return known;
}

function edited(sheet: Spawning, key: keyof CreationDefaults, typed: string): void {
    const { change, spawn } = sheet;
    const options: CreationDefaults = Object.fromEntries(
        Object.entries(spawn.options ?? {}).filter(([option]) => option !== key),
    );
    if (typed !== '') {
        options[key] = key === 'memory' || key === 'disk' ? typed.toUpperCase() : typed;
    }
    change({ ...spawn, options });
}

function preview(sheet: Spawning, values: CreationDefaults): PlanLine {
    const image = sheet.view.images?.find((one) => one.name === values.image);
    const download =
        image === undefined
            ? 'Download unknown'
            : image.state === 'absent'
              ? 'Download needed · size unknown'
              : image.state === 'fetching'
                ? 'Downloading'
                : 'On this Mac';
    const details = [
        [values.cpus, 'CPU'],
        [values.memory, 'RAM'],
        [values.disk, 'disk'],
    ] as const;
    const size = details
        .flatMap(([value, unit]) => (value === undefined ? [] : [`${value} ${unit}`]))
        .join(', ');
    const origin =
        values.image === undefined ? 'Image & download unknown' : `${values.image} · ${download}`;
    return {
        title: `${origin} · ${size || 'Default size'}`,
        items: details.map(([value, unit]) => `${unit} · ${value ?? 'Default'}`),
    };
}

export function Resources({
    entry,
    lines,
    sheet,
}: {
    readonly entry: LibraryEntry;
    readonly lines: readonly PlanLine[];
    readonly sheet: Spawning;
}): ReactElement {
    const known = useDefaults(sheet, entry);
    const summary = preview(sheet, { ...known, ...sheet.spawn.options });
    return (
        <div className="fld">
            <span>The plan</span>
            <Plan lines={[summary, ...lines]} />
            {sheet.source === 'engine' ? (
                <details>
                    <summary className="lnk">Edit image and size</summary>
                    <div className="frow">
                        {fields.map(([key, label]) => (
                            <label className="fld" key={key}>
                                <span>{label}</span>
                                <input
                                    onChange={(event) => {
                                        edited(sheet, key, event.target.value);
                                    }}
                                    placeholder={known[key] ?? 'Default'}
                                    value={sheet.spawn.options?.[key] ?? ''}
                                />
                            </label>
                        ))}
                    </div>
                    <span className="hint">
                        Leave blank for defaults. Use sizes like 8G or 256G.
                    </span>
                </details>
            ) : null}
        </div>
    );
}
