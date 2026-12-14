import { useCallback, useMemo, useState } from 'react';
import type { ReactElement } from 'react';

import { actOf } from '../../../../../application/fleet/acts.ts';
import type { Ask } from '../../../../../application/fleet/acts.ts';
import type { Fleet } from '../../../../../application/fleet/gateway.ts';
import type {
    Call,
    Device,
    Extension,
    LibraryEntry,
    MachineMachinefile,
    Need,
    Operation,
} from '../../../../../application/fleet/model.ts';
import type { Read } from '../../../../../application/fleet/read.ts';
import type { View } from '../../../../../application/fleet/viewed.ts';
import { working } from '../../../../../application/gateway/work.ts';
import type { Work } from '../../../../../application/gateway/work.ts';
import { parsed } from '../../../../../application/routes/route.ts';
import type { Route } from '../../../../../application/routes/route.ts';
import { useAsk } from '../../shell/ask.tsx';
import { useFleet, useRead } from '../../shell/fleeted.tsx';
import type { TabModule } from '../../shell/modules.ts';
import type { Announce } from '../../shell/navigation.tsx';
import { useAnnounce, useNavigation } from '../../shell/navigation.tsx';
import { MachinefileBody } from './body.tsx';
import { saying, useOpeners } from './openers.tsx';
import type { Openers } from './openers.tsx';
import type { Pressed, Unfolded } from './pressed.ts';
import { seenOf } from './seen.ts';

import sheet from './machinefile.css?inline';

function valueOf<T>(read: Read<T>, none: T): T {
    return read.kind === 'read' ? read.value : none;
}

function useUnfolded(): Unfolded {
    const [open, setOpen] = useState<ReadonlySet<string>>(new Set());
    const toggle = useCallback((what: string): void => {
        setOpen((before) => {
            const after = new Set(before);
            if (after.has(what)) {
                after.delete(what);
            } else {
                after.add(what);
            }
            return after;
        });
    }, []);
    return useMemo(() => {
        const under = (prefix: string): ReadonlySet<string> =>
            new Set(
                [...open]
                    .filter((one) => one.startsWith(prefix))
                    .map((one) => one.slice(prefix.length)),
            );
        return {
            areas: under('area:'),
            detail: open.has('detail'),
            settings: under('setting:'),
            toggle,
        };
    }, [open, toggle]);
}

const NO_DEVICES: readonly Device[] = [];
const NO_EXTENSIONS: readonly Extension[] = [];
const NO_LIBRARY: readonly LibraryEntry[] = [];
const NO_NEEDS: readonly Need[] = [];
const NO_OPERATIONS: readonly Operation[] = [];

type Reads = {
    readonly devices: readonly Device[];
    readonly extensions: readonly Extension[];
    readonly library: readonly LibraryEntry[];
    readonly needs: readonly Need[];
    readonly operations: readonly Operation[];
};

function useReads(fleet: Fleet): Reads {
    return {
        devices: valueOf(useRead(fleet.devices), NO_DEVICES),
        extensions: valueOf(useRead(fleet.extensions), NO_EXTENSIONS),
        library: valueOf(useRead(fleet.library), NO_LIBRARY),
        needs: valueOf(useRead(fleet.needs), NO_NEEDS),
        operations: valueOf(useRead(fleet.operations), NO_OPERATIONS),
    };
}

// invariant: an act runs only once the owner confirmed it, and what it became is said in the live region, a failure
// too, never dropped.
type Asking = { readonly announce: Announce; readonly ask: Ask; readonly fleet: Fleet };

async function asked({ announce, ask, fleet }: Asking, call: Call, view: View): Promise<void> {
    const answer = await ask(actOf(call, view, fleet.built));
    if (answer !== undefined) {
        const ran = await fleet.run(call, answer);
        announce(ran.said);
    }
}

function useWork(announce: Announce): Work {
    return useMemo(
        () =>
            working((error) => {
                announce(error instanceof Error ? error.message : 'The act could not run.');
            }),
        [announce],
    );
}

type Pressing = {
    readonly act: (call: Call) => void;
    readonly chosen: Readonly<Record<string, boolean>>;
    readonly fleet: Fleet;
    readonly machine: string;
    readonly open: (route: Route) => void;
    readonly openers: Openers;
    readonly setChosen: (
        chosen: (before: Readonly<Record<string, boolean>>) => Readonly<Record<string, boolean>>,
    ) => void;
};

function pressedOf(pressing: Pressing): Pressed {
    const { chosen, fleet, machine, openers } = pressing;
    return {
        act: pressing.act,
        built: (call) => fleet.built(call.name),
        edit: (verb, opener) => {
            openers.edit({ extension: verb.extension, level: verb.level }, opener);
        },
        go: (route) => {
            pressing.open(parsed(`#/${route}`).route);
        },
        pick: (name, apply) => {
            pressing.setChosen((before) => ({ ...before, [name]: apply }));
        },
        picked: (name) => chosen[name] !== false,
        why: (setting, opener) => {
            const { extension } = setting.origin;
            openers.why(
                { machine, setting: setting.id, ...(extension === undefined ? {} : { extension }) },
                opener,
            );
        },
    };
}

// invariant: machinefile.list is asked once each time the tab opens (17 s measured) and never polled; the tab draws
// "Checking…" until it answers.
function MachinefileTab({ machine }: { readonly machine: string }): ReactElement {
    const { clock, fleet } = useFleet();
    const ask = useAsk();
    const announce = useAnnounce();
    const { open } = useNavigation();
    const openers = useOpeners(useMemo(() => saying(announce), [announce]));
    const work = useWork(announce);
    const listed = useMemo(() => fleet.machinefile(machine), [fleet, machine]);
    const machinefile = useRead<MachineMachinefile>(listed);
    const reads = useReads(fleet);
    const [chosen, setChosen] = useState<Readonly<Record<string, boolean>>>({});
    const unfolded = useUnfolded();
    const now = clock();
    const seen = seenOf({ ...reads, chosen, machine, machinefile, now });
    const view: View = {
        ...reads,
        ...(machinefile.kind === 'read' ? { machinefiles: { [machine]: machinefile.value } } : {}),
        now,
        usual: fleet.usual,
    };
    const act = (call: Call): void => {
        work.begin(async () => {
            await asked({ announce, ask, fleet }, call, view);
        });
    };
    const pressed = pressedOf({ act, chosen, fleet, machine, open, openers, setChosen });
    return (
        <>
            <style>{sheet}</style>
            <MachinefileBody pressed={pressed} seen={seen} unfolded={unfolded} />
        </>
    );
}

export const module: TabModule = {
    applies: () => true,
    id: 'machinefile',
    kind: 'core',
    Tab: MachinefileTab,
};
