import { Button, Dot, Gauge, ShareBar, Trace } from '@spwn/components/graphite';
import type { Share, Slot, Tone } from '@spwn/components/graphite';
import type { ComponentProps, ReactNode } from 'react';

import { Computer } from './computer.tsx';
import { Mark } from './marks.tsx';

type Target = { readonly id: string; readonly name: string };

export function MachinePicker({
    host,
    guests,
    selected,
    onSelect,
    icon,
}: {
    readonly host: Target;
    readonly guests: readonly Target[];
    readonly selected: string;
    readonly onSelect: (id: string) => void;
    readonly icon?: ReactNode;
}) {
    return (
        <label className="switch-target" title="Switch machine">
            {icon ?? <span aria-hidden="true">⌄</span>}
            <select
                aria-label="Switch machine"
                onChange={(event) => {
                    onSelect(event.currentTarget.value);
                }}
                value={selected}
            >
                <option value={host.id}>{host.name}</option>
                {guests.length > 0 ? (
                    <optgroup label="Guests">
                        {guests.map((g) => (
                            <option key={g.id} value={g.id}>
                                {g.name}
                            </option>
                        ))}
                    </optgroup>
                ) : null}
            </select>
        </label>
    );
}

export function MachineStatus({ tone, label }: { readonly tone: Tone; readonly label: string }) {
    return (
        <span className="f-status">
            <Dot tone={tone} />
            {label}
        </span>
    );
}

export function MachineIdentity({
    name,
    kind,
    detail,
    status,
    picker,
    actions,
}: {
    readonly name: string;
    readonly kind: 'device' | 'guest';
    readonly detail: string;
    readonly status: ComponentProps<typeof MachineStatus>;
    readonly picker?: ReactNode;
    readonly actions?: ReactNode;
}) {
    return (
        <header className="f-identity">
            <Mark name={kind} />
            <div>
                <h2>
                    {name}
                    {picker}
                </h2>
                <p>{detail}</p>
            </div>
            <MachineStatus {...status} />
            {actions}
        </header>
    );
}

type Readout<T> =
    | { readonly kind: 'missing'; readonly reason: string }
    | { readonly kind: 'read'; readonly value: T; readonly caption: string };
export function LoadHistory({
    reading,
}: {
    readonly reading: Readout<ComponentProps<typeof Trace>['series']>;
}) {
    return (
        <section className="f-stat">
            <h3>CPU load</h3>
            {reading.kind === 'read' ? (
                <>
                    <strong>{reading.caption}</strong>
                    <Trace label={reading.caption} series={reading.value} />
                </>
            ) : (
                <p>{reading.reason}</p>
            )}
        </section>
    );
}
export function MemoryUsage({ reading }: { readonly reading: Readout<number> }) {
    return (
        <section className="f-stat">
            <h3>Memory</h3>
            {reading.kind === 'read' ? (
                <>
                    <Gauge ratio={reading.value} />
                    <p>{reading.caption}</p>
                </>
            ) : (
                <p>{reading.reason}</p>
            )}
        </section>
    );
}

export function MemoryAllocation({
    capacity,
    parts,
    reserve,
}: {
    readonly capacity: string;
    readonly parts: readonly (Share & { readonly slot: Slot })[];
    readonly reserve?: Share;
}) {
    return (
        <section className="f-stat">
            <h3>Allocation · {capacity}</h3>
            <ShareBar kept={reserve} parts={parts} size="xl" />
            <div className="f-legend">
                {[...parts, ...(reserve ? [reserve] : [])].map((item) => (
                    <span key={item.name}>
                        {item.name} · {Math.round(item.share * 100)}%
                    </span>
                ))}
            </div>
        </section>
    );
}

export function MachineOverview({
    identity,
    load,
    memory,
    active,
    mac,
    onInspect,
}: {
    readonly identity: ComponentProps<typeof MachineIdentity>;
    readonly load: ComponentProps<typeof LoadHistory>['reading'];
    readonly memory: ComponentProps<typeof MemoryUsage>['reading'];
    readonly active: boolean;
    readonly mac: boolean;
    readonly onInspect: () => void;
}) {
    return (
        <div className="f-overview">
            <MachineIdentity {...identity} />
            <button
                aria-label="Inspect machine"
                className="f-model"
                onClick={onInspect}
                type="button"
            >
                <Computer active={active} host={identity.kind === 'device'} mac={mac} />
            </button>
            <div className="f-grid">
                <LoadHistory reading={load} />
                <MemoryUsage reading={memory} />
            </div>
        </div>
    );
}

export function MachinefileCard({
    title,
    description,
    system,
    action,
}: {
    readonly title: string;
    readonly description: string;
    readonly system: string;
    readonly action: { readonly onPreview: () => void } | { readonly reason: string };
}) {
    return (
        <article className="f-stat">
            <Mark name="draft" />
            <h3>{title}</h3>
            <p>{description}</p>
            <small>{system}</small>
            {'onPreview' in action ? (
                <Button press={action.onPreview}>Preview</Button>
            ) : (
                <p>{action.reason}</p>
            )}
        </article>
    );
}
