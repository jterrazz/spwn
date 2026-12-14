import { Button, Dot, PageHead, Section } from '@spwn/components/graphite';
import type { ReactElement, ReactNode } from 'react';

import { actOf } from '../../../../../application/fleet/acts.ts';
import type { Call, Device, Operation } from '../../../../../application/fleet/model.ts';
import { servedOf } from '../../../../../application/fleet/read.ts';
import { freeMemory } from '../../../../../application/fleet/rules.ts';
import { gb, plural } from '../../../../../application/fleet/said.ts';
import { Icon } from '../../parts/icons.tsx';
import { useAsk } from '../../shell/ask.tsx';
import { useFleet, useRead } from '../../shell/fleeted.tsx';
import type { PageModule } from '../../shell/modules.ts';
import { useAnnounce, useNavigation } from '../../shell/navigation.tsx';

import sheet from './devices.css?inline';

const NONE = <span className="none">—</span>;

const PAIR: Call = { inputs: {}, name: 'devices.pair' };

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
    if (reach === undefined) {
        return NONE;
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
function freeOf(device: Device, operations: readonly Operation[]): ReactNode {
    const free = servedOf(device.reach) === 'ok' ? freeMemory(device, operations) : undefined;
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
    const { open } = useNavigation();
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
            <td className="t2">{hardwareOf(device) ?? NONE}</td>
            <td className="num">{machines === undefined ? NONE : machines.length}</td>
            <td className="num">{freeOf(device, operations)}</td>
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
function useAdd(devices: readonly Device[], operations: readonly Operation[]): () => void {
    const { clock, fleet } = useFleet();
    const announce = useAnnounce();
    const ask = useAsk();
    return () => {
        const act = actOf(PAIR, { devices, library: [], now: clock(), operations }, fleet.built);
        void (async (): Promise<void> => {
            const answer = await ask(act);
            if (answer !== undefined) {
                const ran = await fleet.run(PAIR, answer);
                announce(ran.said);
            }
        })();
    };
}

function Page(): ReactElement {
    const { fleet } = useFleet();
    const devices = useRead(fleet.devices);
    const operations = useRead(fleet.operations);
    const engine = useRead(fleet.engine);
    const listed = devices.kind === 'read' ? devices.value : [];
    const running = operations.kind === 'read' ? operations.value : [];
    const current =
        engine.kind === 'read' && engine.value.state === 'running'
            ? engine.value.version
            : undefined;
    const add = useAdd(listed, running);
    return (
        <>
            <style href="graphite-devices" precedence="medium">
                {sheet}
            </style>
            <PageHead
                actions={
                    <Button icon={<Icon name="plus" />} press={add} weight="primary">
                        Add a device…
                    </Button>
                }
                sub={
                    devices.kind === 'read'
                        ? `${plural(listed.length, 'computer')} of yours run Spwn`
                        : undefined
                }
                title="Devices"
            />
            {devices.kind === 'read' ? (
                <Table current={current} devices={listed} operations={running} />
            ) : null}
        </>
    );
}

export const module: PageModule = { Page, routes: ['devices'] };
