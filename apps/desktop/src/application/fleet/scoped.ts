import type { Composed, Granted } from './composed.ts';
import type { Gives } from './foreseen.ts';

// value: what a scope lets a machine do, in plain words. Every machine may look, so that one alone says nothing. Each is
// value: whole by itself, since a file may name the higher one alone, and it reaches only those it made to start, stop or
// value: delete them.
const SCOPES: Readonly<Record<string, string>> = {
    'machines:manage':
        'May run commands on your other machines, create machines, and start, stop or delete the ones it made',
    'machines:use': 'May run commands on your other machines, open a terminal and copy files',
    'machines:view': 'May look at your machines',
};

// value: what a machine was refused for, in the words of what it may do.
const LACKED: Readonly<Record<string, string>> = {
    'machines:manage': 'It may not create or delete machines.',
    'machines:use': 'It may only look at your other machines.',
    'machines:view': 'It may not look at your machines.',
};

export const lackedSaid = (needs: string): string =>
    LACKED[needs] ?? 'Its Machinefile does not let it.';

export type Said = { readonly detail: string; readonly title: string };

export const PROTECTED: Said = {
    detail: 'Only you can change or delete it',
    title: 'Protected from other machines',
};

const scopeSaid = (scope: string): Said => ({
    detail: scope,
    title: SCOPES[scope] ?? 'May ask something else of Spwn',
});

// value: what a file gives the machines made from it, none when it gives nothing beyond a look.
export function givenBy({ protection, scopes }: Gives): readonly Said[] {
    const names = scopes.filter((one) => one !== 'machines:view');
    return [...names.map((one) => scopeSaid(one)), ...(protection ? [PROTECTED] : [])];
}

// value: the files that give a machine what it may do, which are not always the one it follows: a file passes on what the
// value: one it builds on gives. None when nobody could read them.
export function giversOf({
    protection,
    scopes,
}: Pick<Composed, 'protection' | 'scopes'>): readonly string[] {
    const from = [scopes?.from ?? '', protection?.held === true ? protection.from : ''];
    return [...new Set(from)].filter((one) => one !== '');
}

// value: why a machine cannot ask Spwn now, by the words of the engine that say it, and what to do about it. One that is
// value: still opening says nothing, and a reason not known here is said as the engine does.
const SHUT: readonly (readonly [RegExp, string])[] = [
    [/^Spwn is opening it/u, ''],
    [/has no program for it/u, 'This build of Spwn cannot do it. Use an installed one.'],
    [/^its disk is full/u, 'Its disk is full. Free some room in it, then restart it.'],
    [/^no key of its SSH server/u, 'Restart it, so Spwn can recognize it again.'],
    [
        /SSH server of the machine forbids it: (?<line>`[^`]+`)/u,
        'Its SSH server forbids it with $<line>. Allow it there, then wait.',
    ],
    [
        /SSH server of the machine forbids it/u,
        'Its SSH server forbids it. Allow it there, then wait.',
    ],
    [
        /is not proved to be the one Spwn made/u,
        'Somebody replaced its disk. Do not trust it: make a new machine.',
    ],
    [/cannot prove it made it/u, 'Spwn cannot prove it made this machine. Make a new one.'],
    [/^its connection ended/u, 'Its connection ended. Wait: Spwn tries again.'],
];

export function shutSaid({ door, scope }: Granted): Said | undefined {
    if (door === undefined || scope === undefined) {
        return undefined;
    }
    const [words, known] = SHUT.find(([each]) => each.test(door)) ?? [];
    const line = words?.exec(door)?.groups?.line ?? '';
    const detail =
        known?.replace('$<line>', () => line) ?? `${door.charAt(0).toUpperCase()}${door.slice(1)}`;
    return detail === '' ? undefined : { detail, title: 'It cannot do it now' };
}

// invariant: a scope nobody could read is said, and never taken for none.
export function grantedSaid({ protection, scope }: Granted): readonly Said[] {
    const unread: Said = {
        detail: 'Spwn could not read it',
        title: 'What it may ask of Spwn is unknown',
    };
    return [
        ...(scope === undefined ? [] : [scope === 'unknown' ? unread : scopeSaid(scope)]),
        ...(protection ? [PROTECTED] : []),
    ];
}
