import { Button, Dot, PageHead, Section } from '@spwn/components/graphite';
import type { ReactElement } from 'react';

import { actOf } from '../../../../../application/fleet/acts.ts';
import type { Call, Device, Operation } from '../../../../../application/fleet/model.ts';
import { servedOf } from '../../../../../application/fleet/read.ts';
import { freeMemory } from '../../../../../application/fleet/rules.ts';
import { gb, plural } from '../../../../../application/fleet/said.ts';
import { Icon } from '../../parts/icons.tsx';
import { useFleet, useRead } from '../../shell/fleeted.tsx';
import type { PageModule } from '../../shell/modules.ts';
import { useAnnounce, useNavigation } from '../../shell/navigation.tsx';

import sheet from './devices.css?inline';
import { useAsk } from '../../shell/ask.tsx';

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
    const reach = servedOf(device.reach);
    const hardware = hardwareOf(device);
    const machines = servedOf(device.machines);
    const free = reach === 'ok' ? freeMemory(device, operations) : undefined;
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
                {reach === undefined ? (
                    NONE
                ) : (
                    <span className="st">
                        <Dot tone={reach === 'ok' ? 'ok' : 'off'} />
                        {reach === 'ok' ? (device.local ? 'Local' : 'Remote') : 'Unreachable'}
                    </span>
                )}
            </td>
            <td className="t2">{hardware ?? NONE}</td>
            <td className="num">{machines === undefined ? NONE : machines.length}</td>
            <td className="num">{free === undefined ? NONE : gb(free)}</td>
            <td className={old ? 'mono' : 'mono t2'}>
                {version === undefined ? (
                    NONE
                ) : (
                    <>
                        {version}
                        {old ? <span className="t3">{' · updates when it is back'}</span> : null}
                    </>
                )}
            </td>
        </tr>
    );
}

function Page(): ReactElement {
    const { clock, fleet } = useFleet();
    const announce = useAnnounce();
    const ask = useAsk();
    const devices = useRead(fleet.devices);
    const operations = useRead(fleet.operations);
    const engine = useRead(fleet.engine);
    const listed = devices.kind === 'read' ? devices.value : [];
    const running = operations.kind === 'read' ? operations.value : [];
    const current =
        engine.kind === 'read' && engine.value.state === 'running' ? engine.value.version : undefined;
    const add = (): void => {
        const act = actOf(
            PAIR,
            { devices: listed, library: [], now: clock(), operations: running },
            fleet.built,
        );
        void ask(act).then(async (answer) => {
            if (answer !== undefined) {
                announce((await fleet.run(PAIR, answer)).said);
            }
        });
    };
    return (
        <>
            <style>{sheet}</style>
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
                                {listed.map((device) => (
                                    <Row
                                        current={current}
                                        device={device}
                                        key={device.id}
                                        operations={running}
                                    />
                                ))}
                            </tbody>
                        </table>
                    </div>
                </Section>
            ) : null}
        </>
    );
}

export const module: PageModule = { Page, routes: ['devices'] };
