import { appNamed } from '../../../../../application/fleet/apps.ts';
import type { App, Handmade } from '../../../../../application/fleet/apps.ts';
import type { Check, LibraryEntry, Plan } from '../../../../../application/fleet/model.ts';
import { stamp } from '../../../../../application/fleet/said.ts';
import type { Said, Value, Verb } from './seen.ts';
import { updateOf } from './updates.ts';

type AppRow = Check & { readonly app: App };

export const isApp = (row: Check): row is AppRow => row.app !== undefined;

const WORDS: Readonly<Record<App['state'], string>> = {
    absent: 'Missing',
    changed: 'Changed',
    outdated: 'Old version',
    present: 'Installed',
    unknown: 'Not read',
};

const MADE: Readonly<Record<Handmade['state'], string>> = {
    changed: 'Changed by hand',
    gone: 'Removed by hand',
};

// invariant: a passing app says what a person did by hand, quietly: it is theirs, so it is no difference.
export function saidOfApp({ app, at, state }: AppRow, now: number): Said {
    const word = WORDS[app.state];
    if (state === 'fail') {
        return { kind: 'fail', word };
    }
    if (state === 'pass' && app.handmade !== undefined) {
        return { kind: 'note', said: MADE[app.handmade.state] };
    }
    return state === 'pass'
        ? { kind: 'pass', title: `${word} · checked ${stamp(at, now)}` }
        : { kind: 'unread', said: word };
}

export const valueOfApp = ({ app, have, want }: AppRow): Value =>
    app.state === 'outdated' && have !== '' && want !== ''
        ? { have, kind: 'diff', want }
        : { kind: 'plain', text: have };

// value: what an app says once unfolded. What brings it back is the engine's own words, drawn as they come.
export function factsOfApp(row: AppRow, now: number): readonly (readonly [string, string])[] {
    const { app, at, have, want, why } = row;
    const by = [app.manager, app.package].filter((one) => one !== undefined).join(' · ');
    const facts: readonly (readonly [string, string | undefined])[] = [
        ['Why', why],
        ['On this machine', have],
        [app.state === 'outdated' ? 'Newest' : 'Expected', want],
        ['Installed by', by],
        [app.state === 'outdated' ? 'Updates every app' : 'Repair', app.fix],
        ['Placed', app.handmade?.why],
        ['Repair', app.handmade?.fix],
        ['In its Machinefile', app.plugin],
        ['Read', at === 0 ? undefined : stamp(at, now)],
    ];
    return facts.flatMap(([name, said]) =>
        said === undefined || said === '' ? [] : [[name, said] as const],
    );
}

// invariant: an app has its own button only when the plan's step key is about it and about no other. Every other app
// invariant: is repaired with the whole Machinefile, and has none. An old one is never repaired, for applying does not
// invariant: update: its own update moves it, held to the plan the owner read by the mark the engine gives.
export function repairOf(
    { app, have, state, why }: AppRow,
    alone: Plan['alone'],
    { library, machine }: { readonly library: readonly LibraryEntry[]; readonly machine: string },
): undefined | Verb {
    if (app.state === 'outdated') {
        return updateOf({ app, have, ...(why === undefined ? {} : { why }) }, machine, library);
    }
    if (state !== 'fail' || alone?.plugin !== app.plugin) {
        return undefined;
    }
    return {
        kind: 'repair',
        label: app.state === 'absent' ? 'Install…' : 'Repair…',
        repair: { key: alone.key, name: appNamed(app.plugin, library), plugin: app.plugin },
    };
}
