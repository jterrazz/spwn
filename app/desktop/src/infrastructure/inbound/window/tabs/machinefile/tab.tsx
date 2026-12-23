import { useCallback, useMemo, useState } from 'react';
import type { ReactElement, ReactNode } from 'react';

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
import { servedOf } from '../../../../../application/fleet/read.ts';
import type { Read } from '../../../../../application/fleet/read.ts';
import type { View } from '../../../../../application/fleet/viewed.ts';
import { parsed } from '../../../../../application/routes/route.ts';
import type { Route } from '../../../../../application/routes/route.ts';
import type { Announce } from '../../shell/context.tsx';
import { usePage, useRead } from '../../shell/context.tsx';
import type { TabModule } from '../../shell/modules.ts';
import { MachinefileBody } from './body.tsx';
import { useOpeners } from './openers.tsx';
import type { Openers } from './openers.tsx';
import { appliedOf } from './picked.ts';
import type { Chosen } from './picked.ts';
import { usePicks } from './picks.tsx';
import type { Picks } from './picks.tsx';
import type { Pressed, Unfolded } from './pressed.ts';
import { seenOf } from './seen.ts';
import { Selection } from './selection.tsx';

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
    const act = actOf(call, view, fleet.built);
    const answer = await ask(act);
    if (answer !== undefined) {
        const ran = await fleet.run(act.call, answer);
        announce(ran.said);
    }
}

type Pressing = {
    readonly act: (call: Call) => void;
    readonly chosen: Chosen;
    readonly fleet: Fleet;
    readonly machine: string;
    readonly named: string;
    readonly open: (route: Route) => void;
    readonly openers: Openers;
    readonly picks: Picks;
};

function pressedOf(pressing: Pressing): Pressed {
    const { chosen, fleet, machine, openers, picks } = pressing;
    return {
        act: pressing.act,
        built: (call) => fleet.built(call.name, call),
        change: (opener) => {
            openers.change(machine, opener);
        },
        edit: (verb, opener) => {
            openers.edit({ extension: verb.extension, level: verb.level }, opener);
        },
        go: (route) => {
            pressing.open(parsed(`#/${route}`).route);
        },
        pick: (name, apply) => {
            picks.pick(machine, name, apply);
        },
        picked: (name) => appliedOf([name], chosen).length > 0,
        why: (setting, opener) => {
            const { extension } = setting.origin;
            openers.why(
                {
                    declared: setting.detail.declared,
                    expected: setting.detail.expected,
                    machine,
                    machinefile: pressing.named,
                    setting: setting.id,
                    ...(extension === undefined ? {} : { extension }),
                },
                opener,
            );
        },
    };
}

// invariant: machinefile.list is asked once each time the tab opens (17 s measured) and never polled; the tab draws
// "Checking…" until it answers.
function MachinefileTab({ machine }: { readonly machine: string }): ReactElement {
    const { fleet } = usePage();
    return fleet.canReview?.(machine) === false ? (
        <p className="empty">Machinefiles are available only on This Mac and its local guests.</p>
    ) : (
        <LocalTab key={machine} machine={machine} />
    );
}

function useChecked(machine: string, file: Read<MachineMachinefile>): Read<MachineMachinefile> {
    const { fleet } = usePage();
    const health = useRead(fleet.health);
    const last =
        health.kind === 'read'
            ? servedOf(health.value)?.find((one) => one.machine === machine)
            : undefined;
    return file.kind === 'read' && last !== undefined && fleet.source === 'engine'
        ? { ...file, value: { ...file.value, checks: last.checks, checked: last.at ?? 0 } }
        : file;
}

function NoFile({ machine }: { readonly machine: string }): ReactElement {
    const { open } = usePage();
    return (
        <section className="unchecked">
            <h2>{machine} follows no Machinefile.</h2>
            <p className="t2">A Machinefile describes what to install and check.</p>
            <button
                className="btn"
                onClick={() => {
                    open({ page: 'library', query: {} });
                }}
                type="button"
            >
                Browse Machinefiles
            </button>
        </section>
    );
}

// value: the file by its name while it is read again, and what its plan waits for.
function Reading({ file }: { readonly file: Read<MachineMachinefile> }): ReactNode {
    if (file.kind !== 'read' || !file.refresh) {
        return null;
    }
    const { acting } = file.refresh;
    return (
        <>
            <p className="t2">{servedOf(file.value.file)}</p>
            {acting === undefined ? null : (
                <p className="t3" role="status">
                    {acting}
                </p>
            )}
        </>
    );
}

function LocalTab({ machine }: { readonly machine: string }): ReactElement {
    const { announce, ask, begin, clock, fleet, open } = usePage();
    const { drawn, openers } = useOpeners();
    const listed = useMemo(() => fleet.machinefile(machine), [fleet, machine]);
    const file = useRead<MachineMachinefile>(listed);
    const machinefile = useChecked(machine, file);
    const reads = useReads(fleet);
    const picks = usePicks();
    const chosen = picks.chosen(machine);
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
        begin(async () => {
            await asked({ announce, ask, fleet }, call, view);
        });
    };
    if (file.kind === 'read' && file.value.follows === false) {
        return <NoFile machine={machine} />;
    }
    const named = reads.library.find((one) => one.id === seen.library)?.name ?? '—';
    const pressed = pressedOf({ act, chosen, fleet, machine, named, open, openers, picks });
    return (
        <>
            <style href="window-machinefile" precedence="tab">
                {sheet}
            </style>
            <Reading file={file} />
            <MachinefileBody pressed={pressed} seen={seen} unfolded={unfolded} />
            {machinefile.kind === 'read' && machinefile.value.plan !== undefined ? (
                <Selection
                    key={machinefile.value.plan.digest}
                    machine={machine}
                    plan={machinefile.value.plan}
                />
            ) : null}
            {drawn}
        </>
    );
}

export const module: TabModule = {
    applies: () => true,
    id: 'machinefile',
    kind: 'core',
    Tab: MachinefileTab,
};
