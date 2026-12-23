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
import { isUnserved, servedOf } from '../../../../../application/fleet/read.ts';
import type { Read } from '../../../../../application/fleet/read.ts';
import { UPDATE } from '../../../../../application/fleet/updated.ts';
import type { View } from '../../../../../application/fleet/viewed.ts';
import { parsed } from '../../../../../application/routes/route.ts';
import type { Route } from '../../../../../application/routes/route.ts';
import type { Refused } from '../../parts/refused.tsx';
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
import { NoFile, Reading, restedOf, Resting, restingOf } from './resting.tsx';
import { useReview } from './review.tsx';
import { seenOf } from './seen.ts';
import type { Repair, Seen } from './seen.ts';
import { Selection } from './selection.tsx';
import { useUpdates } from './updates.ts';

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

const none = (): void => undefined;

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
    readonly refused: Refused | undefined;
    readonly repair: (repair: Repair) => void;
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
        refused: pressing.refused,
        repair: pressing.repair,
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
    // invariant: checks read live beside the apps are newer than the last ones a background run observed.
    if (file.kind === 'read' && fleet.source === 'engine' && !isUnserved(file.value.checks)) {
        return { ...file, value: { ...file.value, checked: file.at } };
    }
    const last =
        health.kind === 'read'
            ? servedOf(health.value)?.find((one) => one.machine === machine)
            : undefined;
    return file.kind === 'read' && last !== undefined && fleet.source === 'engine'
        ? { ...file, value: { ...file.value, checks: last.checks, checked: last.at ?? 0 } }
        : file;
}

type Drawn = {
    readonly chosen: Chosen;
    readonly file: Read<MachineMachinefile>;
    readonly machinefile: MachineMachinefile | undefined;
    readonly named: string;
    readonly picks: Picks;
    readonly resting: string | undefined;
    readonly seen: Seen;
    readonly view: View;
};

function useDrawn(machine: string): Drawn {
    const { clock, fleet } = usePage();
    const listed = useMemo(() => fleet.machinefile(machine), [fleet, machine]);
    const file = useRead<MachineMachinefile>(listed);
    const machinefile = useChecked(machine, file);
    const reads = useReads(fleet);
    const picks = usePicks();
    const chosen = picks.chosen(machine);
    const now = clock();
    const formed = seenOf({ ...reads, chosen, machine, machinefile, now });
    const resting = fleet.source === 'engine' ? restingOf(reads.devices, machine) : undefined;
    const seen = resting === undefined ? formed : restedOf(formed);
    const value = machinefile.kind === 'read' ? machinefile.value : undefined;
    return {
        chosen,
        file,
        machinefile: value,
        named: reads.library.find((one) => one.id === seen.library)?.name ?? '—',
        picks,
        resting,
        seen,
        view: {
            ...reads,
            ...(value === undefined ? {} : { machinefiles: { [machine]: value } }),
            now,
            usual: fleet.usual,
        },
    };
}

function LocalTab({ machine }: { readonly machine: string }): ReactElement {
    const { announce, ask, begin, fleet, open } = usePage();
    const { drawn, openers } = useOpeners();
    const { file, machinefile, resting, seen: read, view, ...pressing } = useDrawn(machine);
    const { refused, seen, update } = useUpdates(
        machine,
        read,
        file.kind === 'read' ? file.value.checks : undefined,
        view,
    );
    const unfolded = useUnfolded();
    const [advice, explain] = useState('');
    const { expired, review } = useReview(machine, explain, none, view);
    if (machinefile?.follows === false) {
        return <NoFile machine={machine} />;
    }
    const pressed = pressedOf({
        ...pressing,
        act: (call) => {
            if (call.name === UPDATE) {
                update(call);
                return;
            }
            begin(async () => {
                await asked({ announce, ask, fleet }, call, view);
            });
        },
        fleet,
        machine,
        open,
        openers,
        refused,
        repair: (one) => {
            review(one.key, false, one);
        },
    });
    return (
        <>
            <style href="window-machinefile" precedence="tab">
                {sheet}
            </style>
            {seen.reread === undefined ? <Reading file={file} /> : null}
            {expired || advice === '' ? null : <p role="alert">{advice}</p>}
            {resting !== undefined && machinefile === undefined ? (
                <Resting name={resting} />
            ) : (
                <MachinefileBody pressed={pressed} seen={seen} unfolded={unfolded} />
            )}
            {machinefile?.plan === undefined ? null : (
                <Selection
                    key={machinefile.plan.digest}
                    machine={machine}
                    plan={machinefile.plan}
                    view={view}
                />
            )}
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
