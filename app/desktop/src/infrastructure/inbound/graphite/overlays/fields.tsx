import { ShareBar } from '@spwn/components/graphite';
import type { KeyboardEvent as Pressed, ReactElement, ReactNode } from 'react';

import type { Device, LibraryEntry } from '../../../../application/fleet/model.ts';
import { servedOf } from '../../../../application/fleet/read.ts';
import { gb } from '../../../../application/fleet/said.ts';
import type { View } from '../../../../application/fleet/viewed.ts';
import { slotOf } from './drawing.tsx';
import { runningOn } from './read.ts';
import type { Spawn, Weighed } from './spawning.ts';
import { freeOn, freshName, MOST, normalName, reachable } from './spawning.ts';

type Fill = {
    readonly change: (spawn: Spawn) => void;
    readonly spawn: Spawn;
    readonly view: View;
};

// invariant: a device's bar is drawn only from served memory: what macOS keeps hatched, each running machine a slot,
// invariant: and the machines the sheet would add hatched white.
function Room({
    device,
    need,
    view,
}: {
    readonly device: Device;
    readonly need: number | undefined;
    readonly view: View;
}): ReactNode {
    const [total, kept, machines] = [
        servedOf(device.memory),
        servedOf(device.kept),
        servedOf(device.machines),
    ];
    if (total === undefined || kept === undefined || machines === undefined) {
        return null;
    }
    const held = machines.filter(
        (one) => one.power === 'running' || runningOn(view, one.id) !== undefined,
    );
    const adding =
        need === undefined
            ? undefined
            : { name: `the new machine · ${gb(need)}`, share: Math.min(need, total) / total };
    return (
        <div style={{ marginTop: 'var(--sp1)' }}>
            <ShareBar
                adding={adding}
                kept={{ name: `kept for macOS · ${gb(kept)}`, share: kept / total }}
                parts={held.map((one, at) => {
                    const memory = servedOf(one.memory) ?? 0;
                    return {
                        name: `${one.id} · ${gb(memory)}`,
                        share: memory / total,
                        slot: slotOf(servedOf(one.colour), at),
                    };
                })}
            />
        </div>
    );
}

function overSaid(device: Device, spawn: Spawn, entry: LibraryEntry, weighs: Weighed): string {
    const memory = servedOf(entry.memory) ?? 0;
    const each = spawn.count > 1 ? `${String(spawn.count)} × ${gb(memory)} = ` : '';
    return `${device.name} has ${gb(weighs.free ?? 0)} free: ${each}${gb(weighs.need ?? 0)} does not fit. Pick another device or make fewer.`;
}

export function OnField({
    change,
    device,
    entry,
    spawn,
    view,
    weighs,
}: Fill & {
    readonly device: Device;
    readonly entry: LibraryEntry;
    readonly weighs: Weighed;
}): ReactElement {
    return (
        <div className="fld">
            <span>On</span>
            <div aria-label="Device" className="seg" role="group">
                {reachable(view).map((one) => {
                    const free = freeOn(view, one);
                    return (
                        <button
                            aria-pressed={one.id === spawn.device}
                            key={one.id}
                            onClick={() => {
                                change({ ...spawn, device: one.id });
                            }}
                            type="button"
                        >
                            {one.name} · {free === undefined ? '—' : gb(free)} free
                        </button>
                    );
                })}
            </div>
            <Room device={device} need={weighs.need} view={view} />
            <span className={weighs.over ? 'warnline' : 'hint'}>
                {weighs.over ? overSaid(device, spawn, entry, weighs) : ''}
            </span>
        </div>
    );
}

function Hint({
    change,
    spawn,
    weighs,
}: Omit<Fill, 'view'> & { readonly weighs: Weighed }): ReactElement {
    const { alternative, taken } = weighs;
    if (taken !== undefined && alternative !== undefined) {
        return (
            <span className="hint no">
                {taken} exists:{' '}
                <button
                    className="lnk"
                    onClick={() => {
                        change({ ...spawn, name: alternative });
                    }}
                    type="button"
                >
                    {alternative}?
                </button>
            </span>
        );
    }
    if (spawn.count > 1) {
        return <span className="hint">Creates {weighs.names.join(', ')}</span>;
    }
    return <span className="vh-only">Lowercase, digits, dashes.</span>;
}

export function NameFields({
    change,
    entered,
    entry,
    spawn,
    view,
    weighs,
}: Fill & {
    readonly entered: (event: Pressed) => void;
    readonly entry: LibraryEntry;
    readonly weighs: Weighed;
}): ReactElement {
    return (
        <div className="frow">
            <label className="fld">
                <span>Name</span>
                <input
                    aria-describedby="sp-hint"
                    autoComplete="off"
                    data-in="sname"
                    onChange={(event) => {
                        change({ ...spawn, name: normalName(event.target.value) });
                    }}
                    onKeyDown={entered}
                    placeholder={freshName(view, entry)}
                    spellCheck={false}
                    value={spawn.name}
                />
                <span id="sp-hint">
                    <Hint change={change} spawn={spawn} weighs={weighs} />
                </span>
            </label>
            <label className="fld">
                <span>For whom</span>
                <input
                    autoComplete="off"
                    data-in="swho"
                    onChange={(event) => {
                        change({ ...spawn, who: event.target.value });
                    }}
                    onKeyDown={entered}
                    value={spawn.who}
                />
            </label>
        </div>
    );
}

export function CountField({ change, spawn }: Omit<Fill, 'view'>): ReactElement {
    return (
        <div className="fld">
            <span>How many</span>
            <div aria-label="How many" className="seg" role="group">
                {Array.from({ length: MOST }, (_, at) => at + 1).map((count) => (
                    <button
                        aria-pressed={spawn.count === count}
                        key={count}
                        onClick={() => {
                            change({ ...spawn, count });
                        }}
                        type="button"
                    >
                        {count}
                    </button>
                ))}
            </div>
        </div>
    );
}
