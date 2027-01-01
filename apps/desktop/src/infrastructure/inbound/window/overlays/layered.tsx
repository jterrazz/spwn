import { useEffect, useRef, useState } from 'react';
import type { ReactElement, ReactNode } from 'react';

import { commandOf } from '../../../../application/fleet/commands.ts';
import { failedOf } from '../../../../application/fleet/gateway.ts';
import type { Fleet, Job } from '../../../../application/fleet/gateway.ts';
import type { Call } from '../../../../application/fleet/model.ts';
import { stoodOf } from '../../../../application/fleet/stood.ts';
import { seatName } from '../../../../application/fleet/viewed.ts';
import type { Consequence, View } from '../../../../application/fleet/viewed.ts';
import type { Shell } from '../../../../application/gateway/shell.ts';
import type { Begin } from '../../../../application/gateway/work.ts';
import { Beginning } from '../shell/context.tsx';
import type { Changing } from './change.tsx';
import { MachinefileChange } from './change.tsx';
import { SignInSheet } from './coded.tsx';
import { Confirmation } from './confirm.tsx';
import type { Copy } from './copy.ts';
import { opened } from './focus.ts';
import type { Layer, Layering } from './held.ts';
import type { Creation } from './journey.tsx';
import { launch } from './launch.ts';
import { Pairing } from './pairing.tsx';
import type { Quit } from './quitting.tsx';
import { Quitting } from './quitting.tsx';
import { Renaming } from './renaming.tsx';
import type { SignInAt, SignIns } from './signin.ts';
import { SpawnSheet } from './spawn.tsx';
import type { Spawn } from './spawning.ts';
import { editedSpawn, spawnable, spawnCall, submitting } from './spawning.ts';
import type { Upkeeping } from './upkeep.tsx';
import { Upkeep } from './upkeep.tsx';

export type Around = {
    readonly alive: () => boolean;
    readonly record: (creation: Creation) => void;
    readonly announce: (said: string) => void;
    readonly report: (said: string, failed?: boolean) => void;
    readonly begin: Begin;
    readonly close: () => void;
    readonly copy: Copy;
    readonly fleet: Fleet;
    readonly page: Shell['page'];
    readonly perform: (call: Call) => void;
    readonly quit: Quit | undefined;
    readonly shown: Layering['shown'];
    readonly signIns: SignIns;
    readonly toast: (said: string) => void;
    readonly view: View;
};

function Spawned({ around, spawn }: { readonly around: Around; readonly spawn: Spawn }): ReactNode {
    const { begin, close, copy, fleet, shown, view } = around;
    const go = (job?: Job): void => {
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
            await launch(around, pending, call, job);
        });
    };
    return (
        <SpawnSheet
            begin={begin}
            built={fleet.built}
            change={(next) => {
                shown({ kind: 'spawn', spawn: editedSpawn(spawn, next) });
            }}
            close={close}
            composing={fleet.composing}
            copy={copy}
            defaults={fleet.defaults}
            job={fleet.job}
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
    // invariant: the machine is the one this sheet opened on, whichever file is picked since.
    const [standing] = useState(async () => await stoodOf(fleet, call, view));
    const change = (): void => {
        close();
        begin(async () => {
            const stood = await standing;
            const ran =
                'said' in stood
                    ? stood
                    : await fleet.run({ ...call, marks: stood.marks }, { kind: 'yes' });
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
    const [busy, setBusy] = useState(false);
    const open = useRef(true);
    useEffect(() => {
        open.current = true;
        return () => {
            open.current = false;
        };
    }, []);
    // invariant: what a sheet left meanwhile became is said beside the page, and opens nothing.
    const run = async (): Promise<void> => {
        setBusy(true);
        const ran = await fleet.run(call, { kind: 'yes' });
        if (!open.current) {
            around.report(ran.said, failedOf(ran));
            return;
        }
        setBusy(false);
        if (ran.kind === 'refused') {
            shown({ kind: 'upkeep', upkeep: { ...upkeep, refused: ran.said } });
            return;
        }
        close();
        toast(ran.said);
    };
    return (
        <Upkeep
            busy={busy}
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

function Signed({ around, at }: { readonly around: Around; readonly at: SignInAt }): ReactElement {
    return (
        <SignInSheet
            at={at}
            begin={around.begin}
            close={around.close}
            named={seatName(around.view, at.machine)}
            open={around.page}
            signIns={around.signIns}
        />
    );
}

// invariant: a confirmation answered settles its promise before it closes, so its asker hears the owner's answer and
// invariant: never the cancel that closing would say.
function Raised({ around, layer }: { readonly around: Around; readonly layer: Layer }): ReactNode {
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
                key={layer.turn ?? layer.act.title}
                meet={meet}
                reading={layer.reading === true}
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
    if (layer.kind === 'rename') {
        return <Renaming around={around} machine={layer.machine} />;
    }
    if (layer.kind === 'signin') {
        return <Signed around={around} at={layer.at} />;
    }
    if (layer.kind === 'quit') {
        return around.quit === undefined ? null : (
            <Quitting close={close} quit={around.quit} running={layer.running} view={view} />
        );
    }
    return (
        <Pairing aimed={around.fleet.aimed} begin={around.begin} close={close} perform={perform} />
    );
}

export function Layered(raised: { readonly around: Around; readonly layer: Layer }): ReactElement {
    return (
        <Beginning.Provider value={raised.around.begin}>
            <Raised {...raised} />
        </Beginning.Provider>
    );
}
