import type { ReactElement, ReactNode } from 'react';

import { commandOf } from '../../../../application/fleet/commands.ts';
import type { Fleet, Ran } from '../../../../application/fleet/gateway.ts';
import type { Call, Operation } from '../../../../application/fleet/model.ts';
import type { Consequence, View } from '../../../../application/fleet/viewed.ts';
import type { Begin } from '../../../../application/gateway/work.ts';
import type { Changing } from './change.tsx';
import { MachinefileChange } from './change.tsx';
import { Confirmation } from './confirm.tsx';
import { opened, returned } from './focus.ts';
import type { Layer, Layering } from './held.ts';
import type { Creation } from './journey.tsx';
import { Pairing } from './pairing.tsx';
import type { Quit } from './quitting.tsx';
import { Quitting } from './quitting.tsx';
import { SpawnSheet } from './spawn.tsx';
import type { Spawn } from './spawning.ts';
import { editedSpawn, refusedSpawn, spawnable, spawnCall, submitting } from './spawning.ts';
import type { Upkeeping } from './upkeep.tsx';
import { Upkeep } from './upkeep.tsx';

export type Around = {
    readonly record: (creation: Creation) => void;
    readonly announce: (said: string) => void;
    readonly report: (said: string) => void;
    readonly begin: Begin;
    readonly close: () => void;
    readonly copy: (line: string) => void;
    readonly fleet: Fleet;
    readonly perform: (call: Call) => void;
    readonly quit: Quit | undefined;
    readonly shown: Layering['shown'];
    readonly toast: (said: string) => void;
    readonly view: View;
};

async function launch(
    around: Around,
    pending: ReturnType<typeof submitting>,
    call: Call,
): Promise<void> {
    const { announce, fleet, shown } = around;
    let active: Creation | undefined;
    const accepted = (operation: Operation, index: number): void => {
        const name = pending.batch.remaining[index];
        if (!operation.spawn || !operation.target || name === undefined) {
            return;
        }
        if (active === undefined && shown(null, pending.request)) {
            opened(`machine/${encodeURIComponent(operation.target)}/overview`);
            returned(null);
        }
        if (active && active.operation.id !== operation.id) {
            around.record({ ...active, done: true });
        }
        active = { operation, name };
        around.record(active);
    };
    const ran: Ran = await fleet.run(call, { kind: 'yes' }, accepted).catch((error: unknown) => ({
        kind: 'refused' as const,
        said: error instanceof Error ? error.message : String(error),
    }));
    if (active) {
        if (ran.kind === 'done') {
            around.record({ ...active, done: true });
        } else {
            const retry = refusedSpawn(pending, ran.said, ran.completed, ran.unfollowed);
            around.record({ ...active, retry, done: true });
            announce(retry.refusal);
            const id = encodeURIComponent(active.operation.target);
            if (globalThis.location.hash !== `#/machine/${id}/overview`) {
                around.report(retry.refusal);
            }
        }
        return;
    }
    if (ran.kind === 'refused') {
        const retry = refusedSpawn(pending, ran.said, ran.completed, ran.unfollowed);
        if (shown({ kind: 'spawn', spawn: retry }, pending.request)) {
            announce(retry.refusal);
        }
        return;
    }
    if (shown(null, pending.request)) {
        opened('machines');
        returned(null);
    }
}

function Spawned({ around, spawn }: { readonly around: Around; readonly spawn: Spawn }): ReactNode {
    const { begin, close, copy, fleet, shown, view } = around;
    const go = (): void => {
        const entry = spawnable(view).find((one) => one.id === spawn.machinefile);
        if (entry === undefined) {
            return;
        }
        const pending = submitting(view, entry, spawn);
        if (!shown({ kind: 'spawn', spawn: pending })) {
            return;
        }
        const call = spawnCall(view, entry, pending, fleet.source);
        begin(async () => {
            await launch(around, pending, call);
        });
    };
    return (
        <SpawnSheet
            built={fleet.built}
            change={(next) => {
                shown({ kind: 'spawn', spawn: editedSpawn(spawn, next) });
            }}
            close={close}
            copy={copy}
            defaults={fleet.defaults}
            {...(fleet.source === 'engine' ? { hardware: fleet.device } : {})}
            go={go}
            source={fleet.source}
            spawn={spawn}
            view={view}
        />
    );
}

function Changed({
    around,
    changing,
}: {
    readonly around: Around;
    readonly changing: Changing;
}): ReactElement {
    const { announce, begin, close, copy, fleet, shown, view } = around;
    const call: Call = {
        inputs: { machine: changing.machine, machinefile: changing.picked ?? '<machinefile>' },
        name: 'machinefile.follow',
    };
    const change = (): void => {
        close();
        begin(async () => {
            const ran = await fleet.run(call, { kind: 'yes' });
            announce(ran.said);
        });
    };
    return (
        <MachinefileChange
            change={change}
            changing={changing}
            close={close}
            command={commandOf(call, fleet.built)}
            copy={copy}
            pick={(picked) => {
                shown({ changing: { machine: changing.machine, picked }, kind: 'machinefile' });
            }}
            view={view}
        />
    );
}

function Upkept({
    around,
    upkeep,
}: {
    readonly around: Around;
    readonly upkeep: Upkeeping;
}): ReactElement {
    const { begin, close, copy, fleet, shown, toast } = around;
    const call: Call = {
        inputs: upkeep.at === undefined ? {} : { at: upkeep.at },
        name: 'upkeep.set',
    };
    const run = async (): Promise<void> => {
        const ran = await fleet.run(call, { kind: 'yes' });
        if (ran.kind === 'refused') {
            shown({ kind: 'upkeep', upkeep: { ...upkeep, refused: ran.said } });
            return;
        }
        close();
        toast(ran.said);
    };
    return (
        <Upkeep
            close={close}
            command={commandOf(call, fleet.built)}
            copy={copy}
            pick={(at) => {
                shown({
                    kind: 'upkeep',
                    upkeep: upkeep.now === undefined ? { at } : { at, now: upkeep.now },
                });
            }}
            run={() => {
                begin(run);
            }}
            upkeep={upkeep}
        />
    );
}

// invariant: a confirmation answered settles its promise before it closes, so its asker hears the owner's answer and
// invariant: never the cancel that closing would say.
export function Layered({
    around,
    layer,
}: {
    readonly around: Around;
    readonly layer: Layer;
}): ReactNode {
    const { close, copy, perform, shown, view } = around;
    if (layer.kind === 'confirm') {
        const meet = (consequence: Consequence): void => {
            if (consequence.route !== undefined) {
                if (shown(null)) {
                    opened(consequence.route);
                }
            } else if (consequence.call !== undefined) {
                perform(consequence.call);
            }
        };
        return (
            <Confirmation
                act={layer.act}
                answer={(answer) => {
                    layer.settle(answer);
                    close();
                }}
                copy={copy}
                key={layer.act.title}
                meet={meet}
                view={view}
            />
        );
    }
    if (layer.kind === 'spawn') {
        return <Spawned around={around} spawn={layer.spawn} />;
    }
    if (layer.kind === 'machinefile') {
        return <Changed around={around} changing={layer.changing} />;
    }
    if (layer.kind === 'upkeep') {
        return <Upkept around={around} upkeep={layer.upkeep} />;
    }
    if (layer.kind === 'quit') {
        return around.quit === undefined ? null : (
            <Quitting close={close} quit={around.quit} running={layer.running} />
        );
    }
    return <Pairing close={close} perform={perform} />;
}
