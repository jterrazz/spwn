import { ShareBar } from '@spwn/components/graphite';
import type { Slot } from '@spwn/components/graphite';
import type { ReactElement, ReactNode } from 'react';

import { servedOf, UNSERVED } from '../../../../application/fleet/read.ts';
import { gb } from '../../../../application/fleet/said.ts';
import type { Diagram, Memory, View } from '../../../../application/fleet/viewed.ts';
import { deviceName, placed } from '../../../../application/fleet/viewed.ts';
import { Icon } from '../parts/icons.tsx';
import type { IconName } from '../parts/icons.tsx';
import { machineIcon } from '../parts/machine-icon.ts';

const SLOTS: readonly Slot[] = ['k1', 'k2', 'k3', 'k4'];

// value: the data slot a machine is drawn in: its own colour when the source serves one, else the next in turn.
export function slotOf(colour: string | undefined, at: number): Slot {
    const named = colour?.replace(/^--/u, '');
    return SLOTS.find((one) => one === named) ?? SLOTS[at % SLOTS.length] ?? 'rest';
}

function kindOf(view: View, id: string): IconName {
    const { device, machine } = placed(view, id);
    if (machine === undefined) {
        return device === undefined ? 'cube' : 'host';
    }
    return machineIcon(machine, view.library);
}

function Tile({
    className,
    icon,
    label,
    name,
}: {
    readonly className: string;
    readonly icon: IconName;
    readonly label?: string;
    readonly name: string;
}): ReactElement {
    return (
        <span className={`dt ${className}`}>
            <Icon name={icon} />
            <span className="mono">{name}</span>
            {label === undefined ? null : <span className="dl">{label}</span>}
        </span>
    );
}

const AFTER: Readonly<Record<Diagram['after'], readonly [string, string]>> = {
    deleted: ['gone', 'deleted'],
    off: ['off', 'off'],
    on: ['on re', 'on'],
    rebuilt: ['on re', 'rebuilt'],
};

function Bar({
    device,
    memory,
    takes,
    view,
}: {
    readonly device: string;
    readonly memory: Memory;
    readonly takes: boolean;
    readonly view: View;
}): ReactElement {
    const { change, held, kept, total } = memory;
    const colour = (id: string): string | undefined =>
        servedOf(placed(view, id).machine?.colour ?? UNSERVED);
    return (
        <div className="dbar">
            <ShareBar
                adding={
                    takes
                        ? {
                              name: `the new machine · ${gb(change.size)}`,
                              share: change.size / total,
                          }
                        : undefined
                }
                kept={{ name: `kept for macOS · ${gb(kept)}`, share: kept / total }}
                leaving={takes ? undefined : change.machine}
                parts={held.map((one, at) => ({
                    name: one.machine,
                    share: one.size / total,
                    slot: slotOf(colour(one.machine), at),
                }))}
            />
            <span className="mono t3">
                {`${deviceName(view, device)} ${takes ? '−' : '+'}${gb(change.size)}`}
            </span>
        </div>
    );
}

// invariant: the bar shows the share that comes back only when the act frees memory a running machine held, and the
// invariant: share it takes only when a stopped machine starts; with the memory unserved there is no bar.
export function Drawing({
    diagram,
    view,
}: {
    readonly diagram: Diagram;
    readonly view: View;
}): ReactElement {
    const was = placed(view, diagram.machine).machine?.power === 'running';
    const icon = kindOf(view, diagram.machine);
    const [className, label] = AFTER[diagram.after];
    const takes = diagram.after === 'on' && !was;
    const frees = (diagram.after === 'off' || diagram.after === 'deleted') && was;
    let bar: ReactNode = null;
    if (diagram.memory !== undefined && (frees || takes)) {
        bar = <Bar device={diagram.device} memory={diagram.memory} takes={takes} view={view} />;
    }
    return (
        <div aria-hidden="true" className="dia">
            <div className="drow">
                <Tile className={was ? 'on' : 'off'} icon={icon} name={diagram.machine} />
                <span className="arr">
                    <Icon name="fwd" />
                </span>
                <Tile
                    className={takes ? 'on' : className}
                    icon={icon}
                    label={label}
                    name={diagram.machine}
                />
            </div>
            {bar}
        </div>
    );
}
