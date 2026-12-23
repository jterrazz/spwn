import { Dot, HealthCount, Section } from '@spwn/components/graphite';
import type { Tone } from '@spwn/components/graphite';
import { program } from '@spwn/core/extension/display';
import type { ReactElement, ReactNode } from 'react';

import type { MachineChecks } from '../../../../../application/fleet/model.ts';
import { servedOf } from '../../../../../application/fleet/read.ts';
import {
    creationSource,
    deviceState,
    machineState,
} from '../../../../../application/fleet/rules.ts';
import { gb } from '../../../../../application/fleet/said.ts';
import { EmptyState } from '../../parts/empty.tsx';
import { Icon } from '../../parts/icons.tsx';
import { iconNamed } from '../../parts/machine-icon.ts';
import type { Kind } from './declared.ts';
import type { Opened } from './opened.ts';
import type { Follower } from './placed.ts';
import { followersOf } from './placed.ts';
import { jobOf } from './planned.ts';

function counted(checks: MachineChecks | undefined): ReactNode {
    if (checks === undefined || checks.checks.length === 0) {
        return <span className="t3">—</span>;
    }
    const states = checks.checks.map((check) => check.state);
    if (states.includes('checking')) {
        return (
            <span className="st">
                <Dot tone="busy" />
                Checking…
            </span>
        );
    }
    if (states.every((state) => state === 'unread')) {
        return <span className="t3">Can't check</span>;
    }
    const [pass, fail] = [
        states.filter((state) => state === 'pass').length,
        states.filter((state) => state === 'fail').length,
    ];
    return (
        <HealthCount
            failing={fail > 0}
            pass={pass}
            title={`${String(pass)} of ${String(states.length)} checks pass`}
            total={states.length}
        />
    );
}

function toneOf(one: Follower, every: Opened): Tone {
    const id = one.machine?.id ?? one.device.id;
    const operation = every.operations.find((op) => op.target === id && op.ended === undefined);
    const state =
        one.machine === undefined
            ? deviceState(one.device)
            : machineState(one.machine, one.device, operation);
    const failing =
        every.checks
            .find((checks) => checks.machine === id)
            ?.checks.some((check) => check.state === 'fail') ?? false;
    const needed = every.needs.some((need) => need.band === 'now' && need.machine === id);
    return state.tone === 'ok' && (failing || needed) ? 'warn' : state.tone;
}

function whereOf(one: Follower): string {
    if (one.machine !== undefined) {
        return `on ${one.device.name}`;
    }
    const [model, cpus, memory] = [
        servedOf(one.device.model),
        servedOf(one.device.cpus),
        servedOf(one.device.memory),
    ];
    return model === undefined || cpus === undefined || memory === undefined
        ? '—'
        : `${model} · ${String(cpus)} cores · ${gb(memory)}`;
}

function FollowerRow({
    every,
    one,
}: {
    readonly every: Opened;
    readonly one: Follower;
}): ReactElement {
    const id = one.machine?.id ?? one.device.id;
    const opened = (): void => {
        every.open({ machine: id, page: 'machine', tab: 'machinefile' });
    };
    return (
        <div className="row two go" onClick={opened}>
            <Dot tone={toneOf(one, every)} />
            <div className="tx">
                <button
                    className="nbtn"
                    onClick={(event) => {
                        event.stopPropagation();
                        opened();
                    }}
                    title={one.machine === undefined ? one.device.name : every.entry.name}
                    type="button"
                >
                    <Icon
                        name={
                            one.machine === undefined
                                ? 'host'
                                : iconNamed(servedOf(every.entry.icon), every.entry.kind)
                        }
                    />
                    <span className="nm">{one.machine?.name ?? one.device.name}</span>
                </button>
                <span>{whereOf(one)}</span>
            </div>
            {counted(every.checks.find((checks) => checks.machine === id))}
        </div>
    );
}

export function Followers({
    every,
    kind,
}: {
    readonly every: Opened;
    readonly kind: Kind;
}): ReactElement {
    const followers = followersOf(every.entry.id, every.devices);
    if (followers.length > 0) {
        return (
            <Section title="Machines that follow it">
                {followers.map((one) => (
                    <FollowerRow every={every} key={one.machine?.id ?? one.device.id} one={one} />
                ))}
            </Section>
        );
    }
    const file = servedOf(every.entry.file);
    return (
        <Section title="Machines that follow it">
            <EmptyState
                command={
                    every.source === 'engine' || file === undefined
                        ? undefined
                        : `${program} spawn ${jobOf(file)}`
                }
                docs={every.docs}
                sentence="None yet."
                verb={
                    kind === 'device' || !creationSource(every.entry) ? undefined : (
                        <button
                            className="btn sm"
                            onClick={() => {
                                every.spawn(every.entry);
                            }}
                            type="button"
                        >
                            <Icon name="plus" />
                            Spawn one
                        </button>
                    )
                }
            />
        </Section>
    );
}
