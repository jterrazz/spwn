import { useState } from 'react';

import { actOf } from '../../../../../application/fleet/acts.ts';
import { appNamed } from '../../../../../application/fleet/apps.ts';
import type { App } from '../../../../../application/fleet/apps.ts';
import { failedOf } from '../../../../../application/fleet/gateway.ts';
import { leftOnRow } from '../../../../../application/fleet/leftalone.ts';
import type {
    Call,
    LibraryEntry,
    MachineMachinefile,
} from '../../../../../application/fleet/model.ts';
import type { Read } from '../../../../../application/fleet/read.ts';
import { UPDATE } from '../../../../../application/fleet/updated.ts';
import type { View } from '../../../../../application/fleet/viewed.ts';
import { text } from '../../../../../application/fleet/viewed.ts';
import { useRefused } from '../../parts/refused.tsx';
import type { Refused } from '../../parts/refused.tsx';
import { usePage } from '../../shell/context.tsx';
import type { Area, Seen, Setting, Verb } from './seen.ts';
import { flying, isUnread, named, NONE } from './underway.ts';
import type { Flight } from './underway.ts';

export type Old = { readonly app: App; readonly have: string; readonly why?: string };

// value: the managers whose apps the engine moves one at a time (packages/core/machine/plugin, each one's `update`), and who
// value: moves those of the others.
const MOVED = new Set(['apt', 'brew', 'bun', 'cask', 'mise', 'uv']);
const TERMINAL = 'Update it in a terminal';
const OTHERS: Readonly<Record<string, string>> = {
    mas: 'The App Store updates it',
    pkg: 'Update it by hand',
    script: 'Update it by hand',
};

const isUpdate = (verb: undefined | Verb): verb is Extract<Verb, { kind: 'act' }> =>
    verb?.kind === 'act' && verb.call.name === UPDATE;

const updating = (machine: string, old: readonly Old[], name: string): Call => ({
    inputs: { on: machine, plugin: old.map(({ app }) => app.plugin).join(' ') },
    name: UPDATE,
    shown: {
        from: Object.fromEntries(old.map(({ app, have }) => [app.plugin, have])),
        name,
    },
});

// invariant: an old app is updated from its row only where the engine moves that app by itself; who does it is said of
// invariant: any other, and why of one the engine leaves.
export function updateOf(old: Old, machine: string, library: readonly LibraryEntry[]): Verb {
    const { manager = '', plugin } = old.app;
    if (!MOVED.has(manager)) {
        return { kind: 'elsewhere', said: OTHERS[manager] ?? TERMINAL };
    }
    const left = leftOnRow(old.why);
    if (left !== undefined) {
        return { kind: 'elsewhere', said: left };
    }
    const call = updating(machine, [old], appNamed(plugin, library));
    return { call, hover: false, kind: 'act', label: 'Update…' };
}

// value: every old app of a machine the window can update, in one question, from two on.
export function updateAll(olds: readonly Old[], machine: string): { readonly update?: Verb } {
    const mine = olds.filter(
        ({ app, why }) => MOVED.has(app.manager ?? '') && leftOnRow(why) === undefined,
    );
    if (mine.length < 2) {
        return {};
    }
    const count = String(mine.length);
    const call = updating(machine, mine, `${count} apps`);
    return { update: { call, hover: false, kind: 'act', label: `Update all ${count}…` } };
}

// value: the verbs of a tab, each update turned by `turn` into what stands in its place.
function turned(seen: Seen, turn: (call: Call, label: string) => undefined | Verb): Seen {
    const setting = (one: Setting): Setting => {
        const { verb, ...rest } = one;
        const now = isUpdate(verb) ? turn(verb.call, verb.label) : verb;
        return now === undefined ? rest : { ...rest, verb: now };
    };
    const area = ({ update, ...rest }: Area): Area => {
        const now = isUpdate(update) ? turn(update.call, update.label) : update;
        // value: what stands in place of each update is said on its row, so the one for all leaves with them.
        const kept = now?.kind === 'elsewhere' ? undefined : now;
        return {
            ...rest,
            folded: rest.folded.map(setting),
            open: rest.open.map(setting),
            ...(kept === undefined ? {} : { update: kept }),
        };
    };
    return { ...seen, areas: seen.areas.map(area) };
}

const elsewhere = (said: string) => (): Verb => ({ kind: 'elsewhere', said });

// invariant: a machine at rest updates nothing.
export const restingUpdates = (seen: Seen): Seen =>
    turned(seen, elsewhere('Start it to update it'));

type Asked = Flight & { readonly from: unknown };

// value: whether what an update moved is no longer waited for: its Machinefile was read again, or that read failed.
const isSettled = ({ from, said }: Asked, listed: unknown, file: Read<MachineMachinefile>) =>
    said === 'Updated' && (from !== listed || isUnread(file));

const pluginsOf = (call: Call): ReadonlySet<string> => named(text(call, 'plugin').split(' '));

function during(seen: Seen, { at, moved, said }: Flight): Seen {
    const reason = said === 'Updated' ? 'Reading it again' : 'One update at a time';
    return turned(seen, (call, label) => {
        const [one = '', ...others] = pluginsOf(call);
        if (others.length > 0) {
            return { kind: 'unavailable', label, reason };
        }
        if (moved.has(one)) {
            return { busy: false, kind: 'doing', said: 'Updated' };
        }
        return at.has(one)
            ? { busy: true, kind: 'doing', said }
            : { kind: 'unavailable', label, reason };
    });
}

export type Updates = {
    readonly refused: Refused | undefined;
    readonly seen: Seen;
    readonly update: (call: Call) => void;
};

// invariant: one update at a time is asked from a tab: its apps say it on their rows until their Machinefile was read
// invariant: again or that read failed, and why it did not go is said beside them, once.
export function useUpdates(
    machine: string,
    seen: Seen,
    file: Read<MachineMachinefile>,
    view: View,
): Updates {
    const { announce, ask, begin, fleet } = usePage();
    const { refuse, refused } = useRefused(machine);
    const [flight, setFlight] = useState<Asked>();
    const listed = file.kind === 'read' ? file.value.checks : undefined;
    const update = (call: Call): void => {
        const at = pluginsOf(call);
        const say = (said: Flight['said'], moved = NONE): void => {
            setFlight({ at: said === 'Updated' ? NONE : at, from: listed, moved, said });
        };
        const stop = (said?: string, unanswered?: true): void => {
            setFlight(undefined);
            refuse(said, undefined, unanswered);
        };
        refuse();
        say('Preparing…');
        begin(async () => {
            try {
                const act = actOf(call, view, fleet.built);
                const answer = await ask(act);
                if (answer === undefined) {
                    stop();
                    return;
                }
                say('Updating…');
                const ran = await fleet.run(act.call, answer);
                if (ran.kind === 'refused') {
                    const own = failedOf(ran) && ran.offer === undefined;
                    stop(own ? ran.said : undefined, ran.unanswered);
                    if (!failedOf(ran)) {
                        announce(ran.said);
                    }
                    return;
                }
                say('Updated', named(ran.moved ?? []));
                announce(ran.said);
            } catch (error) {
                stop(error instanceof Error ? error.message : String(error));
            }
        });
    };
    const told = flying(machine, view, file);
    const mine = flight === undefined || isSettled(flight, listed, file) ? undefined : flight;
    const both = mine?.said === 'Updating…' && told?.said === 'Updating…';
    // value: the engine says which app it is at; until it does, each app this tab asked for.
    const now = both ? { ...told, at: told.at.size > 0 ? told.at : mine.at } : (mine ?? told);
    const carried = turned(seen, (call, label) =>
        fleet.built(call.name, call)
            ? { call, hover: false, kind: 'act', label }
            : { kind: 'elsewhere', said: TERMINAL },
    );
    return { refused, seen: now === undefined ? carried : during(carried, now), update };
}
