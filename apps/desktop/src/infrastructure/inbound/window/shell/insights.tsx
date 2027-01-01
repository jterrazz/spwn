import type { Device, Operation } from '../../../../application/fleet/model.ts';
import { servedOf } from '../../../../application/fleet/read.ts';
import { givenOf } from '../parts/given.ts';
import { Computer } from '../ui/computer.tsx';
import { Btn, place } from './controls.tsx';

const gb = (n: number) => `${Number(n.toFixed(1))} GB`;

function snapshot({
    devices,
    kept,
    needs,
}: {
    devices: readonly Device[];
    kept: boolean;
    needs?: number | undefined;
}) {
    const online = devices.filter((d) => d.reach === 'ok');
    const known = online.filter((d) => servedOf(d.machines) !== undefined);
    const guests = known.flatMap((d) => servedOf(d.machines) ?? []);
    const running = guests.filter((g) => g.power === 'running');
    const allocated = running.map((g) => servedOf(g.memory));
    const complete =
        known.length > 0 && allocated.every((value) => value !== null && value !== undefined);
    const stats = [
        [
            'Devices online',
            devices.length > 0 ? `${online.length} / ${devices.length}` : 'None',
            'devices',
            kept ? 'Last known state' : 'Manage connections',
        ],
        [
            'Running guests',
            known.length > 0
                ? guests.length > 0
                    ? `${running.length} / ${guests.length}`
                    : 'None'
                : '—',
            'machines',
            known.length < devices.length ? 'On reporting devices' : 'Across all devices',
        ],
        [
            'Running guest RAM',
            complete ? gb(allocated.reduce<number>((sum, n) => sum + (n ?? 0), 0)) : '—',
            'machines',
            'Assigned on reporting devices',
        ],
        ['Needs attention', needs ?? '—', 'health', 'Review checks'],
    ] as const;

    return { stats, online, guests, running };
}
function Models({
    devices,
    running,
}: Pick<ReturnType<typeof snapshot>, 'running'> & { devices: readonly Device[] }) {
    return (
        <div aria-hidden className="sp-models">
            {devices
                .slice(0, 4)
                .toReversed()
                .map((d) => (
                    <Computer active={d.reach === 'ok'} host key={d.id} />
                ))}
            {running.slice(0, 3).map((g) => (
                <Computer active host={false} key={g.id} mac={g.system === 'macos'} />
            ))}
        </div>
    );
}
export function FleetPulse({
    devices,
    kept,
    needs,
}: {
    devices: readonly Device[];
    kept: boolean;
    needs?: number | undefined;
}) {
    const { stats, online, guests, running } = snapshot({ devices, kept, needs });
    return (
        <section aria-label="Fleet snapshot" className="sp-pulse">
            <div className="sp-pulse-head">
                <div>
                    <small>{kept ? 'Last known fleet' : 'Fleet snapshot'}</small>
                    <h2>
                        {devices.length
                            ? online.length
                                ? online.length === 1
                                    ? online[0]?.name
                                    : `${online.length} connected devices`
                                : 'No device online'
                            : 'Connect your first device'}
                    </h2>
                    <p>
                        {guests.length
                            ? `${running.length} running · ${
                                  guests.filter((g) => g.power === 'stopped').length
                              } stopped`
                            : 'No machines reported'}
                        {online.length < devices.length
                            ? ` · ${devices.length - online.length}${
                                  devices.length - online.length === 1
                                      ? ' device without live data'
                                      : ' devices without live data'
                              }`
                            : ''}
                    </p>
                </div>
                <Models devices={devices} running={running} />
            </div>
            <div className="sp-stats">
                {stats.map(([label, score, page, note]) => (
                    <Btn key={label} to={page}>
                        <span>{label}</span>
                        <b>{score}</b>
                        <small>{note}</small>
                    </Btn>
                ))}
            </div>
        </section>
    );
}
function slot(colour: string, index: number) {
    const fallback = `var(--slot-${index % 5})`;
    return /^--k[1-6]$/u.test(colour) ? `var(--day-${colour.slice(2)}, ${fallback})` : fallback;
}

function RamBreakdown({
    parts,
    excess,
}: {
    parts: NonNullable<ReturnType<typeof givenOf>>;
    excess: number;
}) {
    return (
        <>
            <div aria-hidden className="sp-ramline">
                {parts.parts.map((x, i) => (
                    <i
                        key={i}
                        style={{
                            width: `${x.share * 100}%`,
                            background: slot(x.colour, i),
                        }}
                    />
                ))}
                {parts.kept && (
                    <i className="sp-reserved" style={{ width: `${parts.kept.share * 100}%` }} />
                )}
            </div>
            <div className="sp-legend">
                {parts.parts.map((x, i) => (
                    <span key={i}>
                        <i style={{ background: slot(x.colour, i) }} />
                        {x.name} <b>{gb(x.size)}</b>
                    </span>
                ))}
                {parts.kept ? (
                    <span>
                        <i className="sp-reserved" />
                        Host reserve <b>{gb(parts.kept.size)}</b>
                    </span>
                ) : (
                    <span>Host reserve unknown</span>
                )}
                {excess > 0 ? (
                    <span className="sp-over">{gb(excess)} over capacity</span>
                ) : parts.kept ? (
                    <span>{gb(-excess)} unassigned</span>
                ) : (
                    <span>{gb(-excess)} outside guest allocations</span>
                )}
            </div>
        </>
    );
}
function isMeasured(d: Device, parts: ReturnType<typeof givenOf>) {
    return (
        d.reach === 'ok' &&
        servedOf(d.machines) !== undefined &&
        parts !== undefined &&
        (parts.idle || parts.sum !== undefined)
    );
}
function allocationOf(d: Device, operations: readonly Operation[], capacity: number | undefined) {
    const total = servedOf(d.memory) ?? capacity;
    const parts =
        total !== undefined && total > 0 ? givenOf({ ...d, memory: total }, operations) : undefined;
    const measured = isMeasured(d, parts);
    const sum = parts?.parts.reduce((s, p) => s + p.size, 0) ?? 0;
    const excess = sum + (parts?.kept?.size ?? 0) - (total ?? 0);

    return { measured, parts, total, sum, excess };
}
export function Allocation({
    device: d,
    operations,
    capacity,
}: {
    device?: Device | undefined;
    capacity?: number | undefined;
    operations: readonly Operation[];
}) {
    if (!d) {
        return null;
    }

    const { measured, parts, total, sum, excess } = allocationOf(d, operations, capacity);
    return (
        <section aria-label={`${d.name} allocation`} className="sp-allocation">
            <div className="sp-all-title">
                <Btn i="device" to={place(d.id)}>
                    {d.name}
                </Btn>
                <small>{d.local ? 'Local' : 'Remote'}</small>
                <span>
                    {measured && total !== undefined ? (
                        <>
                            <b>{gb(sum)}</b> of {gb(total)} RAM assigned to guests
                        </>
                    ) : d.reach === 'ok' ? (
                        'Allocation unavailable'
                    ) : (
                        'No live allocation'
                    )}
                </span>
            </div>

            {measured && parts && <RamBreakdown excess={excess} parts={parts} />}
        </section>
    );
}
