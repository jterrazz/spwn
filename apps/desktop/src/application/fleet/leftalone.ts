// value: why the engine leaves an app out of an update (packages/core/machine/plugin, `saying.ts`), by a phrase of each of its
// value: sentences, and the same in a person's words.
const REASONS: readonly (readonly [RegExp, string])[] = [
    [/the installed cop(?:y|ies) changed/u, 'changed by hand'],
    [/does not know who installed|before it kept receipts/u, 'no record of who installed it'],
    [/receipts? (?:is|are) unreadable/u, 'its installed copy is missing or unreadable'],
    [/plugins? needs? (?:it|them)/u, 'another app needs it'],
    [/an unfinished move left/u, 'an earlier move is unfinished'],
    [/could touch the others/u, 'its package manager cannot move it alone'],
    [/cannot write its folder of commands/u, 'its package manager cannot write its commands'],
    [/already there as something else/u, 'something else has the name of its command'],
    [/managers? kept (?:it|them)/u, 'its package manager still uses it'],
    [/does not say which commands/u, 'its package manager does not say what it brings'],
];

const capital = (said: string): string => `${said.charAt(0).toUpperCase()}${said.slice(1)}`;

const reasonOf = (said: string): string | undefined =>
    REASONS.find(([phrase]) => phrase.test(said))?.[1];

// value: how the row of an old app begins when an update leaves it (packages/core/machine/overview, `item.ts`).
const ROW = 'an update leaves it: ';

// value: what stands on the row of an app an update leaves, in place of its button; none for one it moves.
export function leftOnRow(why = ''): string | undefined {
    if (!why.startsWith(ROW)) {
        return undefined;
    }
    const reason = reasonOf(why);
    return reason === undefined ? 'Spwn leaves it' : `${capital(reason)}, Spwn leaves it`;
}

const LEFT = /^(?<plugins>[^:]+): left /iu;
// value: the one sentence of the engine that names packages and no app.
const OLDER = /before it kept receipts/u;

export const isLeft = (said: string): boolean => LEFT.test(said) || OLDER.test(said);

// value: one name of an app for its two spellings, in a sentence that may begin with a capital.
export const plainName = (plugin: string): string => plugin.replace('@spwn/', '').toLowerCase();

const names = (said: string, app: string): boolean =>
    (LEFT.exec(said)?.groups?.plugins ?? '').split(', ').some((one) => plainName(one) === app);

export type Titled = { readonly plugin: string; readonly title: string };

// value: apps in one breath: each by its title, and more than three by their number.
export function together(apps: readonly Titled[]): string {
    const titles = apps.map(({ title }) => title);
    return titles.length > 3
        ? `${String(titles.length)} apps`
        : titles.join(', ').replace(/, (?=[^,]*$)/u, ' and ');
}

export const were = (apps: readonly Titled[]): string => (apps.length > 1 ? 'were' : 'was');

// invariant: an app asked and not moved is said, with the reason the engine gives when it gives one.
export function saidLeft(apps: readonly Titled[], sentences: readonly string[]): string {
    const reasons = new Map<string | undefined, Titled[]>();
    for (const app of apps) {
        const said =
            sentences.find((one) => names(one, plainName(app.plugin))) ??
            sentences.find((one) => OLDER.test(one));
        const reason = said === undefined ? undefined : reasonOf(said);
        reasons.set(reason, [...(reasons.get(reason) ?? []), app]);
    }
    return [...reasons]
        .map(([reason, left]) =>
            reason === undefined
                ? `${together(left)} ${were(left)} left as before.`
                : `${together(left)} ${were(left)} left: ${reason}.`,
        )
        .join(' ');
}
