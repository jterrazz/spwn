import React from 'react';

import { servedOf } from '../../../../application/fleet/read.ts';
import { isRunning, seatOf, stateOf } from '../pages/machine/machine.ts';
import { tabItemsOf } from '../pages/machine/tabs.ts';
import { Computer } from '../ui/computer.tsx';
import { usePage } from './context.tsx';
import { Btn, I, place, useValue } from './controls.tsx';
import { Instruments } from './instrument.tsx';

function Dot({ seat }: { seat: NonNullable<ReturnType<typeof seatOf>> }) {
    const state = stateOf(seat, undefined);
    return (
        <span className="st-dot" data-state={state.key} title={state.label}>
            {state.label}
        </span>
    );
}

type CurrentSeat = NonNullable<ReturnType<typeof seatOf>>;
function Identity({ seat }: { seat: CurrentSeat }) {
    const { device } = seat;
    const guest = seat.kind === 'machine' ? seat.machine : undefined;
    const m = guest ?? device;

    return (
        <>
            <h2>
                {m === device
                    ? 'Host'
                    : m.system === 'macos'
                      ? 'macOS'
                      : m.system === 'linux'
                        ? 'Linux'
                        : 'Guest'}
            </h2>
            <p>
                {[
                    m === device ? (servedOf(device.model) ?? m.name) : `On ${device.name}`,
                    m === device ? servedOf(m.system) : null,
                    servedOf(m.cpus) === undefined ? null : `${servedOf(m.cpus)} cores`,
                ]
                    .filter(Boolean)
                    .join(' · ')}
            </p>
        </>
    );
}
function Model({
    seat,
    own,
    measured,
}: {
    seat: CurrentSeat;
    own: ReturnType<typeof tabItemsOf>;
    measured: boolean;
}) {
    const { open } = usePage();
    const { device } = seat;
    const guest = seat.kind === 'machine' ? seat.machine : undefined;
    const m = guest ?? device;

    return (
        <button
            aria-label={`Inspect ${m.name} configuration`}
            className="sp-model"
            disabled={!own.some((t) => t.id === 'machinefile' || t.id === 'machines')}
            key={m.id}
            onClick={() => {
                open(
                    place(
                        m.id,
                        own.some((t) => t.id === 'machinefile') ? 'machinefile' : 'machines',
                    ),
                );
            }}
            title="Inspect configuration"
        >
            <Computer active={measured} host={m === device} mac={m.system === 'macos'} />
        </button>
    );
}
function GuestLink({ seat, own }: { seat: CurrentSeat; own: ReturnType<typeof tabItemsOf> }) {
    const { device } = seat;
    const guests =
        seat.kind !== 'machine' && device.reach === 'ok' ? servedOf(device.machines) : undefined;
    if (!guests || !own.some((t) => t.id === 'machines')) {
        return null;
    }
    return (
        <Btn cls="sp-glass guest-link" to={place(device.id, 'machines')}>
            {guests.length} {guests.length === 1 ? 'guest' : 'guests'} ·{' '}
            {guests.filter((g) => g.power === 'running').length} running <I n="chevron-right" />
        </Btn>
    );
}
function Idle({ seat, name }: { seat: CurrentSeat; name: string }) {
    const { device } = seat;
    return (
        <div className="sp-idle-machine">
            <I n="moon" />
            {device.reach === 'away'
                ? `Not readable while ${device.name} is away.`
                : `No live readings for ${name}.`}
        </div>
    );
}
export function FleetView() {
    const { fleet, tabs, route } = usePage();
    const devices = useValue(fleet.devices);
    const exts = useValue(fleet.extensions) ?? [];
    if (!devices) {
        return (
            <div className="st-card">
                Waiting for the device list… <Btn to="devices">Inspect devices</Btn>
            </div>
        );
    }
    const seat = route.page === 'machine' ? seatOf(devices, route.machine) : undefined;
    if (!seat) {
        return null;
    }
    const { device } = seat;
    const guest = seat.kind === 'machine' ? seat.machine : undefined;
    const m = guest ?? device;
    const own = tabItemsOf(tabs, seat, exts, 0);
    const measured = device.reach === 'ok' && isRunning(seat) && guest?.agent !== 'silent';
    return (
        <div className="study sp-workspace">
            <section className="sp-machine-focus">
                <div className="sp-unit">
                    <div className="st-hero" data-live={measured}>
                        <div className="sp-hero-body">
                            <Dot seat={seat} />

                            <Identity seat={seat} />
                            <GuestLink own={own} seat={seat} />
                        </div>

                        <Model key={m.id} measured={measured} own={own} seat={seat} />
                    </div>
                    {measured ? (
                        <Instruments
                            hasActivity={own.some((t) => t.id === 'usage')}
                            hasStorage={own.some((t) => t.id === 'storage')}
                            id={m.id}
                            key={m.id}
                        />
                    ) : (
                        <Idle name={m.name} seat={seat} />
                    )}
                </div>
            </section>
        </div>
    );
}
