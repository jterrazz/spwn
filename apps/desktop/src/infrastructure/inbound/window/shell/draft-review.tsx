import { useEffect, useMemo, useRef, useState } from 'react';

import type { Device, Operation, Series } from '../../../../application/fleet/model.ts';
import { servedOf } from '../../../../application/fleet/read.ts';
import { freeMemory } from '../../../../application/fleet/rules.ts';
import { usePage } from './context.tsx';
import { Btn, useValue, value } from './controls.tsx';
import { useDefinitions } from './draft-window.tsx';
import type { Sized } from './drafts.ts';
import { gigabytes } from './drafts.ts';
import { explainPlugins } from './requests.ts';
import { methodOf, pluginName } from './selections.ts';

function useHour(d: Device | undefined, usage: 'cpu' | 'memory') {
    const { fleet } = usePage();
    const current = d?.reach === 'ok';
    return servedOf(
        useValue(
            useMemo(
                () => (current ? fleet.usage(d.id, usage, '1h') : () => () => undefined),
                [current, d?.id, fleet, usage],
            ),
        ),
    );
}
type Hour = { cpu: Series | undefined; mem: Series | undefined };
function roomOf(d: Device, ops: readonly Operation[] | undefined, { cpu, mem }: Hour) {
    const memory = servedOf(d.memory) ?? mem?.max;
    return {
        free: ops ? (freeMemory(d, ops) ?? remaining(memory, mem?.sample?.value)) : undefined,
        memory,
        space: cpu?.disk?.free ?? servedOf(d.diskFree),
    };
}
const UNREAD = { free: undefined, memory: undefined, space: undefined };
function useCapacity(doc: Sized, id: string, count: number) {
    const { fleet } = usePage();
    const devices = useValue(fleet.devices) ?? [];
    const d = devices.find((x) => x.id === id) ?? devices[0];
    const ram = gigabytes(doc.size.memory) * count;
    const disk = gigabytes(doc.size.disk) * count;
    const current = d?.reach === 'ok';
    const ops = useValue(fleet.operations);
    const cpu = useHour(d, 'cpu');
    const mem = useHour(d, 'memory');
    const { free, memory, space } = current ? roomOf(d, ops, { cpu, mem }) : UNREAD;
    return { current, d, devices, disk, free, memory, ram, space };
}
function remaining(total?: null | number, used?: null | number) {
    return total === null || total === undefined || used === null || used === undefined
        ? undefined
        : total - used;
}
function exceeds(requested: number, available?: null | number) {
    return available !== null && available !== undefined && requested > available;
}
function useWarnings(doc: Sized, { current, disk, space, ram, memory, free }: Capacity) {
    const { lookup } = useDefinitions();
    const { unknown: unresolved, cycle, truncated } = explainPlugins(doc, lookup);
    return [
        cycle && `Plugin dependency cycle · ${cycle.join(' → ')}`,
        truncated && 'Only part of this dependency graph could be checked.',
        !current && 'The device is unavailable. Reconnect for current readings.',
        exceeds(disk, space) && 'Requested disk size exceeds reported free space.',
        exceeds(ram, memory) && 'Requested RAM exceeds total memory if all copies run together.',
        exceeds(ram, free) &&
            'Not enough free RAM to run every copy now. You can leave them stopped.',
        unresolved.length > 0 && `Missing from the catalogue · ${unresolved.join(', ')}`,
        doc.image !== '@spwn/ubuntu-24.04' &&
            'Review image compatibility with the selected plugins.',
    ].filter((item): item is string => typeof item === 'string');
}
type Capacity = ReturnType<typeof useCapacity>;
function Placement({
    capacity: { d, devices },
    choose,
    copies,
    count,
}: {
    capacity: Capacity;
    choose: (id: string) => void;
    copies: (count: number) => void;
    count: number;
}) {
    return (
        <div className="st-row">
            <label>
                Target{' '}
                <select
                    onChange={(e) => {
                        choose(e.target.value);
                    }}
                    value={d?.id ?? ''}
                >
                    {devices.map((x) => (
                        <option key={x.id} value={x.id}>
                            {x.name}
                        </option>
                    ))}
                </select>
            </label>
            <label>
                Copies{' '}
                <select
                    aria-label="Copies"
                    onChange={(e) => {
                        copies(Number(e.target.value));
                    }}
                    value={count}
                >
                    {[1, 2, 3].map((x) => (
                        <option key={x}>{x}</option>
                    ))}
                </select>
            </label>
        </div>
    );
}
function Estimate({
    capacity: { disk, free, memory, ram, space },
    warnings,
}: {
    capacity: Capacity;
    warnings: readonly string[];
}) {
    return (
        <div className="st-card">
            <h3>
                {ram} GB RAM · {disk} GB disk
            </h3>
            <p>
                {value(free, ' GB free RAM')} of {value(memory, ' GB')} ·{' '}
                {value(space, ' GB free disk')}
            </p>
            {warnings.map((w) => (
                <p className="st-warn" key={w}>
                    {w}
                </p>
            ))}
        </div>
    );
}
function Steps({ count, doc }: { count: number; doc: Sized }) {
    return (
        <>
            <h3>1　Create stopped</h3>
            <p>
                Resolve the system image and create {count} {count === 1 ? 'machine' : 'machines'}.
                Following a file does not install its tools.
            </p>
            <h3>2　Inspect before applying</h3>
            <p>
                {[
                    ...(doc.packs ?? []),
                    ...(doc.plugins ?? []).map((item) =>
                        methodOf(item)
                            ? `${pluginName(item)} via ${methodOf(item)}`
                            : pluginName(item),
                    ),
                ].join(' · ') || 'No packs or plugins requested.'}
            </p>
            <h3>3　Verify</h3>
            <p>{Object.keys(doc.checks ?? {}).join(' · ') || 'No checks requested.'}</p>
            <p>
                Capacity estimate only. A real plan requires a target, resolved dependencies and a
                fresh engine read. No resources are reserved.
            </p>
        </>
    );
}
export function DraftReview({
    doc,
    name,
    dismiss,
}: {
    doc: Sized;
    name: string;
    dismiss: () => void;
}) {
    const [id, choose] = useState('');
    const [count, copies] = useState(1);
    const dialog = useRef<HTMLDialogElement>(null);
    useEffect(() => {
        const el = dialog.current;
        if (!el) {
            return;
        }
        el.showModal();
        return () => {
            el.close();
        };
    }, []);
    const capacity = useCapacity(doc, id, count);
    const warnings = useWarnings(doc, capacity);
    return (
        <dialog className="st-review" onCancel={dismiss} ref={dialog}>
            <div className="st-row">
                <h2 className="st-grow">Review the draft</h2>
                <Btn aria-label="Close preview" i="x" onClick={dismiss} />
            </div>
            <p>
                {name} · {doc.image}
            </p>
            <Placement capacity={capacity} choose={choose} copies={copies} count={count} />
            <Estimate capacity={capacity} warnings={warnings} />
            <Steps count={count} doc={doc} />
            <Btn cls="st-dark" onClick={dismiss}>
                Return to draft
            </Btn>
        </dialog>
    );
}
