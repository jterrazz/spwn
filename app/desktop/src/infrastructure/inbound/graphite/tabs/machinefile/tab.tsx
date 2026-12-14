import { useCallback, useEffect, useMemo, useState } from 'react';
import type { ReactElement } from 'react';

import { actOf } from '../../../../../application/fleet/acts.ts';
import type {
    Call,
    Device,
    Extension,
    LibraryEntry,
    MachineMachinefile,
    Need,
    Operation,
} from '../../../../../application/fleet/model.ts';
import type { Follow, Read } from '../../../../../application/fleet/read.ts';
import type { View } from '../../../../../application/fleet/viewed.ts';
import { parsed } from '../../../../../application/routes/route.ts';
import { useAsk } from '../../shell/ask.tsx';
import { useFleet } from '../../shell/fleeted.tsx';
import type { TabModule } from '../../shell/modules.ts';
import { useAnnounce, useNavigation } from '../../shell/navigation.tsx';
import { MachinefileBody } from './body.tsx';
import type { Pressed, Unfolded } from './body.tsx';
import { saying, useOpeners } from './openers.tsx';
import { seenOf } from './seen.ts';

import sheet from './machinefile.css?inline';

const WAITING = { kind: 'waiting' } as const;

function useHeard<T>(follow: Follow<T>): Read<T> {
    const [heard, setHeard] = useState<Read<T>>(WAITING);
    useEffect(() => follow(setHeard), [follow]);
    return heard;
}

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
            new Set([...open].filter((one) => one.startsWith(prefix)).map((one) => one.slice(prefix.length)));
        return { areas: under('area:'), detail: open.has('detail'), settings: under('setting:'), toggle };
    }, [open, toggle]);
}

const NO_DEVICES: readonly Device[] = [];
const NO_EXTENSIONS: readonly Extension[] = [];
const NO_LIBRARY: readonly LibraryEntry[] = [];
const NO_NEEDS: readonly Need[] = [];
const NO_OPERATIONS: readonly Operation[] = [];

// invariant: machinefile.list is asked once each time the tab opens (17 s measured) and never polled; the tab draws
// "Checking…" until it answers.
function MachinefileTab({ machine }: { readonly machine: string }): ReactElement {
    const { clock, fleet } = useFleet();
    const ask = useAsk();
    const announce = useAnnounce();
    const { open } = useNavigation();
    const openers = useOpeners(useMemo(() => saying(announce), [announce]));
    const listed = useMemo(() => fleet.machinefile(machine), [fleet, machine]);
    const machinefile = useHeard<MachineMachinefile>(listed);
    const devices = valueOf(useHeard(fleet.devices), NO_DEVICES);
    const extensions = valueOf(useHeard(fleet.extensions), NO_EXTENSIONS);
    const library = valueOf(useHeard(fleet.library), NO_LIBRARY);
    const needs = valueOf(useHeard(fleet.needs), NO_NEEDS);
    const operations = valueOf(useHeard(fleet.operations), NO_OPERATIONS);
    const [chosen, setChosen] = useState<Readonly<Record<string, boolean>>>({});
    const unfolded = useUnfolded();
    const now = clock();
    const seen = seenOf({ chosen, devices, extensions, library, machine, machinefile, needs, now });
    const view: View = {
        devices,
        extensions,
        library,
        ...(machinefile.kind === 'read' ? { machinefiles: { [machine]: machinefile.value } } : {}),
        now,
        operations,
        usual: fleet.usual,
    };
    const act = (call: Call): void => {
        void (async () => {
            const answer = await ask(actOf(call, view, fleet.built));
            if (answer !== undefined) {
                announce((await fleet.run(call, answer)).said);
            }
        })();
    };
    const pressed: Pressed = {
        act,
        built: (call) => fleet.built(call.name),
        edit: (verb, opener) => {
            openers.edit({ extension: verb.extension, level: verb.level }, opener);
        },
        go: (route) => {
            open(parsed(`#/${route}`).route);
        },
        pick: (name, apply) => {
            setChosen((before) => ({ ...before, [name]: apply }));
        },
        picked: (name) => chosen[name] !== false,
        why: (setting, opener) => {
            openers.why(
                {
                    machine,
                    setting: setting.id,
                    ...(setting.origin.extension === undefined ? {} : { extension: setting.origin.extension }),
                },
                opener,
            );
        },
    };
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
