import { appNamed } from '../../../../../application/fleet/apps.ts';
import type { App } from '../../../../../application/fleet/apps.ts';
import type { LibraryEntry, Plan } from '../../../../../application/fleet/model.ts';
import { stamp } from '../../../../../application/fleet/said.ts';
import type { Row } from './fixes.ts';
import type { Said, Value, Verb } from './seen.ts';

type AppRow = Row & { readonly app: App };

export const isApp = (row: Row): row is AppRow => row.app !== undefined;

const WORDS: Readonly<Record<App['state'], string>> = {
    absent: 'Missing',
    changed: 'Changed',
    outdated: 'Old version',
    present: 'Installed',
    unknown: 'Not read',
};

export function saidOfApp({ app, at, state }: AppRow, now: number): Said {
    const word = WORDS[app.state];
    if (state === 'fail') {
        return { kind: 'fail', word };
    }
    return state === 'pass'
        ? { kind: 'pass', title: `${word} · checked ${stamp(at, now)}` }
        : { kind: 'unread', said: word };
}

export const valueOfApp = ({ app, have, want }: AppRow): Value =>
    app.state === 'outdated' && have !== '' && want !== ''
        ? { have, kind: 'diff', want }
        : { kind: 'plain', text: have };

// value: `on` is how a command names the machine, and nothing for this Mac.
export function factsOfApp(
    row: AppRow,
    now: number,
    on: string,
): readonly (readonly [string, string])[] {
    const { app, at, have, want, why } = row;
    const by = [app.manager, app.package].filter((one) => one !== undefined).join(' · ');
    const facts: readonly (readonly [string, string | undefined])[] = [
        ['Why', why],
        ['On this machine', have],
        [app.state === 'outdated' ? 'Newest' : 'Expected', want],
        ['Installed by', by],
        [
            app.state === 'outdated' ? 'Update' : 'Repair',
            app.fix === undefined ? undefined : `${app.fix}${on}`,
        ],
        ['In its Machinefile', app.plugin],
        ['Read', stamp(at, now)],
    ];
    return facts.flatMap(([name, said]) =>
        said === undefined || said === '' ? [] : [[name, said] as const],
    );
}

// invariant: an app has its own button only when the plan's step key is about it and about no other. Every other app
// invariant: is repaired with the whole Machinefile, and has none. An old one is never updated from here: applying does
// invariant: not update, and the engine gives no mark that would hold an update to the plan the owner read. Its row says so.
export function repairOf(
    { app, state }: AppRow,
    alone: Plan['alone'],
    library: readonly LibraryEntry[],
): undefined | Verb {
    if (app.state === 'outdated') {
        return { kind: 'elsewhere', said: 'Update it in a terminal' };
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
