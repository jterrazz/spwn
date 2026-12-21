import { Button, Dot, PageHead, Section } from '@spwn/components/graphite';
import { useState } from 'react';
import type { ReactElement, ReactNode } from 'react';

import { actOf } from '../../../../../application/fleet/acts.ts';
import type { Call, Device, Operation } from '../../../../../application/fleet/model.ts';
import { servedOf } from '../../../../../application/fleet/read.ts';
import { freeMemory } from '../../../../../application/fleet/rules.ts';
import { gb, plural } from '../../../../../application/fleet/said.ts';
import { Pairing } from '../../overlays/pairing.tsx';
import { Icon } from '../../parts/icons.tsx';
import { identified, useActivity } from '../../parts/readings.ts';
import { Bones, useRetry } from '../../parts/wait.tsx';
import { usePage, useRead } from '../../shell/context.tsx';
import type { PageModule } from '../../shell/modules.ts';
import { ReadNote } from '../journal/note.tsx';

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
        return device.linked === true ? <>Linked Mac</> : <>Paired device</>;
    }
    return (
        <span className="st">
            <Dot tone={reach === 'ok' ? 'ok' : 'off'} />
            {reach === 'ok' ? (device.local ? 'Local' : 'Remote') : 'Unreachable'}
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
    const version = servedOf(device.version);
    if (version === undefined) {
        return NONE;
    }
    return (
        <>
            {version}
            {current !== undefined && version !== current ? (
                <span className="t3">{' · updates when it is back'}</span>
            ) : null}
        </>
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
    current,
    device,
    operations,
}: {
    readonly current: string | undefined;
    readonly device: Device;
    readonly operations: readonly Operation[];
}): ReactElement {
    const { open } = usePage();
    const { free, memory, cpu } = useActivity(device.id);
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
            <td className="name">
                <button className="nbtn" title={device.name} type="button">
                    <Icon name="host" />
                    <span className="nm">{device.name}</span>
                </button>
            </td>
            <td className="stc">
                <Reach device={device} />
            </td>
            <td className="t2">
                {hardwareOf({
                    ...device,
                    memory: servedOf(device.memory) ?? (memory?.max || device.memory),
                    cpus: cpu?.cores ?? device.cpus,
                }) ?? NONE}
            </td>
            <td className="num">{machines === undefined ? NONE : machines.length}</td>
            <td className="num">{freeOf(device, operations, free)}</td>
            <td className={old ? 'mono' : 'mono t2'}>
                <Version current={current} device={device} />
            </td>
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
    return (
        <Section
            description="A device runs machines; its own page shows them, and its ⋯ menu unlinks it."
            title="Your devices"
        >
            <div className="tscroll">
                <table className="tbl dev">
                    <thead>
                        <tr>
                            <th>Device</th>
                            <th>State</th>
                            <th>Hardware</th>
                            <th className="n1 r">Machines</th>
                            <th className="n1 r">Memory free</th>
                            <th>Spwn</th>
                        </tr>
                    </thead>
                    <tbody>
                        {devices.map((device) => (
                            <Row
                                current={current}
                                device={device}
                                key={device.id}
                                operations={operations}
                            />
                        ))}
                    </tbody>
                </table>
            </div>
        </Section>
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
    const { fleet } = usePage();
    const [devices, slow] = useRetry(fleet.devices);
    const operations = useRead(fleet.operations);
    const engine = useRead(fleet.engine);
    const info = useRead(fleet.device);
    const listed =
        devices.kind === 'read'
            ? devices.value.map((device) =>
                  identified(device, info.kind === 'read' ? info.value : undefined),
              )
            : [];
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
                    devices.kind === 'read'
                        ? `${plural(listed.length, 'computer')} running Spwn`
                        : undefined
                }
                title="Devices"
            />
            {devices.kind === 'waiting' || slow ? (slow ?? <Bones />) : <ReadNote read={devices} />}
            {adding ? (
                <Pairing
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
