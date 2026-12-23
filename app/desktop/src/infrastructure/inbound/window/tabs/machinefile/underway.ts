import { plainName } from '../../../../../application/fleet/leftalone.ts';
import type { MachineMachinefile, Operation } from '../../../../../application/fleet/model.ts';
import { servedOf, UNSERVED } from '../../../../../application/fleet/read.ts';
import type { Read } from '../../../../../application/fleet/read.ts';
import { UPDATE } from '../../../../../application/fleet/updated.ts';
import type { View } from '../../../../../application/fleet/viewed.ts';
import { text } from '../../../../../application/fleet/viewed.ts';

// value: an update under way or just over: the apps it is at, those it moved, and where it is.
export type Flight = {
    readonly at: ReadonlySet<string>;
    readonly moved: ReadonlySet<string>;
    readonly said: 'Preparing…' | 'Updated' | 'Updating…';
};

export const NONE: ReadonlySet<string> = new Set();
export const named = (plugins: readonly string[]): ReadonlySet<string> =>
    new Set(plugins.map(plainName));

// value: every name the engine gives a machine as the target of an operation: its own, or none for this Mac.
function targetsOf(machine: string, { devices }: View): ReadonlySet<string> {
    const here = devices.find((one) => one.local);
    if (here?.id === machine) {
        return new Set(['', 'This Mac', 'this-mac', here.id, here.name]);
    }
    const guest = servedOf(here?.machines ?? UNSERVED)?.find((one) => one.id === machine);
    return new Set([machine, ...(guest === undefined ? [] : [guest.name])]);
}

const STEP = 'update ';
const plugins = (steps: Operation['steps']): ReadonlySet<string> =>
    named(steps.map(({ name }) => name.replace(STEP, '')));

// value: the apps a running update is at: the one its step moves, or, before that step, those it is of and has not moved.
function atOf({ part, step, steps }: Operation, moved: ReadonlySet<string>): ReadonlySet<string> {
    const now = steps.slice(step, step + 1);
    return now.some(({ name }) => name.startsWith(STEP))
        ? plugins(now)
        : named((part ?? '').split(',')).difference(moved);
}

// value: a read again of what a page shows failed.
export const isUnread = (file: Read<MachineMachinefile>): boolean =>
    file.kind === 'read' && file.refresh?.kind === 'unread';

// invariant: an update is under way for as long as the engine says so, whoever asked it and whichever page is open. One
// invariant: that ended after this Machinefile was read shows what it moved, and none starts, until it is read again. A
// invariant: read that failed gives the buttons back, whatever the update moved.
export function flying(
    machine: string,
    view: View,
    file: Read<MachineMachinefile>,
): Flight | undefined {
    const targets = targetsOf(machine, view);
    const updates = view.operations.filter(
        ({ asked }) => asked?.name === UPDATE && targets.has(text(asked, 'on')),
    );
    const now = updates.find(({ ended }) => ended === undefined);
    if (now !== undefined) {
        const { step, steps } = now;
        const moved = plugins(steps.slice(0, step));
        return { at: atOf(now, moved), moved, said: 'Updating…' };
    }
    const over = updates.filter(({ ended = 0 }) => file.kind === 'read' && ended > file.at);
    const moved = plugins(over.flatMap(({ step, steps }) => steps.slice(0, step)));
    return over.length === 0 || isUnread(file) ? undefined : { at: NONE, moved, said: 'Updated' };
}
