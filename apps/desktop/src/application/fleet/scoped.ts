import type { Composed, Granted } from './composed.ts';

// value: what a scope lets a machine do, in plain words. Every machine may look, so that one alone says nothing.
const SCOPES: Readonly<Record<string, string>> = {
    'machines:manage': 'May create, change and delete machines',
    'machines:use': 'May start and stop your other machines, and run commands on them',
    'machines:view': 'May look at your machines',
};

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
export function givenBy({ protection, scopes }: Composed): readonly Said[] {
    const names = (scopes?.names ?? []).filter((one) => one !== 'machines:view');
    return [
        ...names.map((one) => scopeSaid(one)),
        ...(protection?.held === true ? [PROTECTED] : []),
    ];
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
