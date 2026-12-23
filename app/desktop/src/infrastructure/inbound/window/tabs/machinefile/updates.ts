import { useState } from 'react';

import { actOf } from '../../../../../application/fleet/acts.ts';
import { appNamed } from '../../../../../application/fleet/apps.ts';
import type { App } from '../../../../../application/fleet/apps.ts';
import type { Call, LibraryEntry } from '../../../../../application/fleet/model.ts';
import { UPDATE } from '../../../../../application/fleet/updated.ts';
import type { View } from '../../../../../application/fleet/viewed.ts';
import { text } from '../../../../../application/fleet/viewed.ts';
import { useRefused } from '../../parts/refused.tsx';
import type { Refused } from '../../parts/refused.tsx';
import { usePage } from '../../shell/context.tsx';
import type { Area, Seen, Setting, Verb } from './seen.ts';

export type Old = { readonly app: App; readonly have: string };

// value: the managers whose apps the engine moves one at a time (core/machine/plugin, each one's `update`), and who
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
// invariant: any other. `machine` is the guest it stands on, and nothing for a device, whose engine takes no update here.
export function updateOf(
    old: Old,
    machine: string | undefined,
    library: readonly LibraryEntry[],
): Verb {
    const { manager = '', plugin } = old.app;
    if (machine === undefined || !MOVED.has(manager)) {
        return { kind: 'elsewhere', said: OTHERS[manager] ?? TERMINAL };
    }
    const call = updating(machine, [old], appNamed(plugin, library));
    return { call, hover: false, kind: 'act', label: 'Update…' };
}

// value: every old app of a machine the window can update, in one question, from two on.
export function updateAll(
    olds: readonly Old[],
    machine: string | undefined,
): { readonly update?: Verb } {
    const mine = olds.filter(({ app }) => MOVED.has(app.manager ?? ''));
    if (machine === undefined || mine.length < 2) {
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

type Flight = {
    readonly from: unknown;
    readonly plugins: ReadonlySet<string>;
    readonly said: 'Preparing…' | 'Updated' | 'Updating…';
};

const pluginsOf = (call: Call): ReadonlySet<string> => new Set(text(call, 'plugin').split(' '));

function during(seen: Seen, { plugins, said }: Flight): Seen {
    const reason = said === 'Updated' ? 'Reading it again' : 'Another update is under way';
    return turned(seen, (call, label) => {
        const all = [...pluginsOf(call)];
        return all.length === 1 && all.every((one) => plugins.has(one))
            ? { busy: said !== 'Updated', kind: 'doing', said }
            : { kind: 'unavailable', label, reason };
    });
}

export type Updates = {
    readonly refused: Refused | undefined;
    readonly seen: Seen;
    readonly update: (call: Call) => void;
};

// invariant: one update at a time is asked from a tab: its apps say it on their rows until their Machinefile was read
// invariant: again (`listed` is that read), and why it did not go is said beside them, once.
export function useUpdates(machine: string, seen: Seen, listed: unknown, view: View): Updates {
    const { announce, ask, begin, fleet } = usePage();
    const { refuse, refused } = useRefused(machine);
    const [flight, setFlight] = useState<Flight>();
    const update = (call: Call): void => {
        const plugins = pluginsOf(call);
        const say = (said: Flight['said']): void => {
            setFlight({ from: listed, plugins, said });
        };
        refuse();
        say('Preparing…');
        begin(async () => {
            try {
                const act = actOf(call, view, fleet.built);
                const answer = await ask(act);
                if (answer === undefined) {
                    setFlight(undefined);
                    return;
                }
                say('Updating…');
                const ran = await fleet.run(act.call, answer);
                if (ran.kind === 'refused') {
                    setFlight(undefined);
                    refuse(
                        ran.offer === undefined ? ran.said : undefined,
                        undefined,
                        ran.unanswered,
                    );
                    return;
                }
                say('Updated');
                announce(ran.said);
            } catch (error) {
                setFlight(undefined);
                refuse(error instanceof Error ? error.message : String(error));
            }
        });
    };
    const read = flight?.said === 'Updated' && flight.from !== listed;
    const carried = turned(seen, (call, label) =>
        fleet.built(call.name, call)
            ? { call, hover: false, kind: 'act', label }
            : { kind: 'elsewhere', said: TERMINAL },
    );
    return {
        refused,
        seen: flight === undefined || read ? carried : during(carried, flight),
        update,
    };
}
