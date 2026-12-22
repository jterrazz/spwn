import type { ReactElement } from 'react';

import type { Device } from '../../../../../application/fleet/model.ts';
import { gb } from '../../../../../application/fleet/said.ts';
import { latest } from '../../parts/activity.ts';
import { useActivity } from '../../parts/readings.ts';

function Allocation({
    label,
    total,
    used,
}: {
    readonly label: string;
    readonly total: number;
    readonly used: number;
}): null | ReactElement {
    if (total <= 0 || used < 0 || used > total) {
        return null;
    }
    return (
        <section>
            <h3>{label}</h3>
            <div className="space-figures">
                <span>
                    <b>{gb(used)}</b> of {gb(total)}
                </span>
                <span>{gb(total - used)} free</span>
            </div>
            <div aria-hidden="true" className="share">
                <i style={{ width: `${String((100 * used) / total)}%`, background: 'var(--t2)' }} />
            </div>
        </section>
    );
}
export function Capacity({ device }: { readonly device: Device }): null | ReactElement {
    const { cpu, memory } = useActivity(device.id);
    const used = latest(memory);
    const disk = cpu?.disk;
    if (used === undefined && !disk) {
        return null;
    }
    return (
        <div className="device-space">
            {memory && used !== undefined ? (
                <Allocation label="Memory in use" total={memory.max} used={used} />
            ) : null}
            {disk ? (
                <Allocation label="Disk in use" total={disk.total} used={disk.total - disk.free} />
            ) : null}
        </div>
    );
}
