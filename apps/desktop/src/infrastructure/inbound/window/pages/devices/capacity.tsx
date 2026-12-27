import type { ReactElement } from 'react';

import type { Device, Series } from '../../../../../application/fleet/model.ts';
import { gb } from '../../../../../application/fleet/said.ts';
import { diskIn, figureOf, lastReadOf } from '../../parts/activity.ts';
import { useActivity } from '../../parts/readings.ts';
import { usePage } from '../../shell/context.tsx';

function Allocation({
    dated,
    label,
    total,
    used,
}: {
    readonly dated: string | undefined;
    readonly label: string;
    readonly total: number;
    readonly used: number;
}): null | ReactElement {
    if (total <= 0 || used < 0 || used > total) {
        return null;
    }
    return (
        <section>
            <h3>{dated === undefined ? `${label} in use` : `${label} · ${dated}`}</h3>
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
    const { clock } = usePage();
    const [used, disk] = [figureOf(memory), diskIn(cpu)];
    const dated = (series: Series | undefined, at: number | undefined) =>
        at === undefined ? undefined : lastReadOf(series, clock());
    if (!used && !disk) {
        return null;
    }
    return (
        <div className="device-space">
            {memory && used ? (
                <Allocation
                    dated={dated(memory, used.at)}
                    label="Memory"
                    total={memory.max}
                    used={used.value}
                />
            ) : null}
            {disk ? (
                <Allocation
                    dated={dated(cpu, disk.at)}
                    label="Disk"
                    total={disk.total}
                    used={disk.total - disk.free}
                />
            ) : null}
        </div>
    );
}
