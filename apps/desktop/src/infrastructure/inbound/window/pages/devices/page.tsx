import { Button, Dot, PageHead, Section } from '@spwn/components/graphite';
import { useState } from 'react';
import type { ReactElement, ReactNode } from 'react';

import { actOf } from '../../../../../application/fleet/acts.ts';
import type { Call, Device, Operation } from '../../../../../application/fleet/model.ts';
import { servedOf } from '../../../../../application/fleet/read.ts';
import { awayOf, deviceState, freeMemory } from '../../../../../application/fleet/rules.ts';
import { gb, plural } from '../../../../../application/fleet/said.ts';
import { Pairing } from '../../overlays/pairing.tsx';
import { useNow } from '../../parts/aged.ts';
import { Dated } from '../../parts/dated.tsx';
import { Dots } from '../../parts/dots.tsx';
import { Icon } from '../../parts/icons.tsx';
import { useLooked } from '../../parts/looked.ts';
import { identified, useActivity } from '../../parts/readings.ts';
import { Bones } from '../../parts/wait.tsx';
import { usePage, useRead } from '../../shell/context.tsx';
import type { PageModule } from '../../shell/modules.ts';
import { ReadNote } from '../journal/note.tsx';
import { Capacity } from './capacity.tsx';

import sheet from './devices.css?inline';

const NONE = <span className="none">—</span>;

function hardwareOf(device: Device): string | undefined {
    const [model, cpus, memory] = [
        servedOf(device.model),
        servedOf(device.cpus),
        servedOf(device.memory),
    ];
    const parts = [
        ...(model === undefined ? [] : [model]),
        ...(cpus === undefined ? [] : [`${cpus} cores`]),
        ...(memory === undefined ? [] : [gb(memory)]),
    ];
    return parts.length === 0 ? undefined : parts.join(' · ');
}

function Reach({ device }: { readonly device: Device }): ReactElement {
    const reach = servedOf(device.reach);
    if (reach === undefined && device.local) {
        return NONE;
    }
    if (reach === undefined) {
        return device.linked === true ? <>{deviceState(device).label}</> : <>Paired device</>;
    }
    return (
        <span className="st">
            <Dot tone={reach === 'ok' ? 'ok' : 'off'} />
            {reach === 'ok'
                ? device.local
                    ? 'Local'
                    : device.linked === true
                      ? 'Online'
                      : 'Remote'
                : awayOf(device)}
        </span>
    );
}

function Version({
    current,
    device,
}: {
    readonly current: string | undefined;
    readonly device: Device;
}): ReactElement {
    const version = servedOf(device.version) ?? (device.local ? current : undefined);
    if (version === undefined) {
        return NONE;
    }
    return (
        <Dots
            parts={[
                ['version', version],
                ...(current !== undefined && version !== current
                    ? [['other', <span className="t3">different version</span>] as const]
                    : []),
            ]}
        />
    );
}

// value: the hardware in its parts, each kept whole, as it was just measured or else as the device says it.
function Hardware({
    device,
    measured: { cpu, memory },
}: {
    readonly device: Device;
    readonly measured: Pick<ReturnType<typeof useActivity>, 'cpu' | 'memory'>;
}): ReactElement {
    const max = memory?.max === 0 ? undefined : memory?.max;
    const said = hardwareOf({
        ...device,
        cpus: cpu?.cores ?? device.cpus,
        memory: servedOf(device.memory) ?? max ?? device.memory,
    });
    return said === undefined ? (
        NONE
    ) : (
        <Dots parts={said.split(' · ').map((part) => [part, part])} />
    );
}

// invariant: the memory of a device that does not answer is unmeasured, never the last value it answered.
function freeOf(
    device: Device,
    operations: readonly Operation[],
    measured: number | undefined,
): ReactNode {
    const free =
        servedOf(device.reach) === 'ok' ? (freeMemory(device, operations) ?? measured) : undefined;
    return free === undefined ? NONE : gb(free);
}

function Row({
    alone,
    current,
    versions,
    device,
    operations,
}: {
    readonly alone: boolean;
    readonly current: string | undefined;
    readonly device: Device;
    readonly versions: boolean;
    readonly operations: readonly Operation[];
}): ReactElement {
    const { open } = usePage();
    const measured = useActivity(device.id);
    const machines = servedOf(device.machines);
    const version = servedOf(device.version);
    const old = version !== undefined && current !== undefined && version !== current;
    return (
        <tr
            className="go"
            onClick={() => {
                open({ machine: device.id, page: 'machine', tab: 'overview' });
            }}
        >
            <td className="name lead">
                <button className="nbtn" title={device.name} type="button">
                    <Icon name="host" />
                    <span className="nm">{device.name}</span>
                </button>
            </td>
            <td className="stc">
                <Reach device={device} />
            </td>
            <td className="t2">
                <Hardware device={device} measured={measured} />
            </td>
            <td className="num" data-unit={machines?.length === 1 ? 'machine' : 'machines'}>
                {machines === undefined ? NONE : machines.length}
            </td>
            {alone ? null : (
                <td className="num free" data-unit="memory free">
                    {freeOf(device, operations, measured.free)}
                </td>
            )}
            {versions ? (
                <td className={old ? 'mono' : 'mono t2'}>
                    <Version current={current} device={device} />
                </td>
            ) : null}
        </tr>
    );
}

function Table({
    current,
    devices,
    operations,
}: {
    readonly current: string | undefined;
    readonly devices: readonly Device[];
    readonly operations: readonly Operation[];
}): ReactElement {
    // value: a Mac alone says its memory and its disk under its row, so its column of free memory would say it twice.
    const alone = devices.length === 1 && devices[0]?.reach === 'ok';
    const versions = devices.some((one) => servedOf(one.version) !== undefined);
    return (
        <>
            <Section
                description={versions ? 'Open a device to see its machines.' : undefined}
                title="Your devices"
            >
                <div className="tscroll">
                    <table className="tbl stack dev">
                        <thead>
                            <tr>
                                <th>Device</th>
                                <th>State</th>
                                <th>Hardware</th>
                                <th className="n1 r">Machines</th>
                                {alone ? null : <th className="n1 r free">Memory free</th>}
                                {versions ? <th>Spwn</th> : null}
                            </tr>
                        </thead>
                        <tbody>
                            {devices.map((device) => (
                                <Row
                                    alone={alone}
                                    current={current}
                                    device={device}
                                    key={device.id}
                                    operations={operations}
                                    versions={versions}
                                />
                            ))}
                        </tbody>
                    </table>
                </div>
            </Section>
            {alone && devices[0] !== undefined ? <Capacity device={devices[0]} /> : null}
        </>
    );
}

// invariant: nothing is paired unconfirmed: the pairing is asked through the Ask port, and only an answer runs it.
function useAdd(
    devices: readonly Device[],
    operations: readonly Operation[],
): (call: Call) => void {
    const { announce, ask, begin, clock, fleet } = usePage();
    return (call) => {
        const act = actOf(call, { devices, library: [], now: clock(), operations }, fleet.built);
        begin(async () => {
            const answer = await ask(act);
            if (answer !== undefined) {
                const ran = await fleet.run(call, answer);
                announce(ran.said);
            }
        });
    };
}

function Page(): ReactElement {
    const { begin, fleet } = usePage();
    const devices = useRead(fleet.devices);
    const operations = useRead(fleet.operations);
    const engine = useRead(fleet.engine);
    const info = useRead(fleet.device);
    const now = useNow();
    const listed =
        devices.kind === 'read' ? devices.value.map((device) => identified(device, info, now)) : [];
    useLooked(listed);
    const running = operations.kind === 'read' ? operations.value : [];
    const current =
        engine.kind === 'read' && engine.value.state === 'running'
            ? engine.value.version
            : undefined;
    const [adding, setAdding] = useState(false);
    const add = useAdd(listed, running);
    return (
        <>
            <style href="window-devices" precedence="medium">
                {sheet}
            </style>
            <PageHead
                actions={
                    <Button
                        icon={<Icon name="plus" />}
                        press={() => {
                            setAdding(true);
                        }}
                        weight="primary"
                    >
                        Add a device…
                    </Button>
                }
                sub={
                    devices.kind === 'read' ? (
                        <Dated>{`${plural(listed.length, 'computer')} listed`}</Dated>
                    ) : undefined
                }
                title="Devices"
            />
            {devices.kind === 'waiting' ? <Bones /> : null}
            {devices.kind === 'unread' ? <ReadNote read={devices} /> : null}
            {adding ? (
                <Pairing
                    aimed={fleet.aimed}
                    begin={begin}
                    close={() => {
                        setAdding(false);
                    }}
                    perform={add}
                />
            ) : null}
            {devices.kind === 'read' ? (
                <Table current={current} devices={listed} operations={running} />
            ) : null}
        </>
    );
}

export const module: PageModule = { Page, routes: ['devices'] };
