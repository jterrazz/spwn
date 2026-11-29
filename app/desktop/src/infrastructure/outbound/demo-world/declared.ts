import type { Asked, Contribution } from '../../../application/gateway/engine.ts';
import type { PageDocument } from '../../../application/page/document.ts';
import { measured } from './machine.ts';

/**
 * A finding the demo world answers for a check: what it says, under the mark it is listed with, a sentence more of
 * it, and whether it waits for the owner.
 */
export type Found = {
    readonly detail: string;
    readonly mark: string;
    readonly needs: boolean;
    readonly says: string;
};

/** What the demo world answers for the names an extension declares, and the page the extension's entry opens. */
export type Declared = {
    readonly contribution: Contribution;
    readonly findings: readonly Found[];
    readonly page: string;
};

// value: what the demo world answers for a check, by the name it is declared under: the findings it reads.
const FINDINGS: Readonly<Record<string, readonly Found[]>> = {
    expired: [
        {
            detail: 'Sign in again so its pushes keep working.',
            mark: 'key',
            needs: true,
            says: 'GitHub sign-in expired on linux-dev',
        },
    ],
    'nearly-full': [
        {
            detail: 'Images no machine uses can be removed.',
            mark: 'disk',
            needs: false,
            says: '38 GB can be freed on This Mac',
        },
    ],
};

// value: what a card of a machine says of an extension, by the name of a glance or a check it declares.
const CARDED: Readonly<Record<string, string>> = {
    busy: 'CPU 22 % · 6.1 GB',
    expired: '1 sign-in needs you',
    'nearly-full': '41 of 64 GB',
};

// value: the page the demo world writes for an extension, by the name of a history it declares: the one that
// value: measures, for the extension that keeps samples.
const KEPT: Readonly<Record<string, (asked: Asked) => PageDocument>> = { samples: measured };

/** The page an extension contributes. */
export function contributed(contribution: Contribution): string {
    return `${contribution.space}/${contribution.name}`;
}

/** The mark of an entry an extension contributes: one for every extension, since the list of the program declares none. */
export const EXTENDING = 'layers';

/** What the demo world answers for each extension the program lists, in its order. */
export function declared(contributions: readonly Contribution[]): Declared[] {
    return contributions.map((contribution) => ({
        contribution,
        findings: contribution.checks.flatMap((check) => FINDINGS[check] ?? []),
        page: contributed(contribution),
    }));
}

// invariant: a card says what a glance of the extension reads, then what a check of it reads, then that an outline
// invariant: is not built; a written extension the demo world answers nothing for says so.
/** What a card of a machine says of an extension. */
export function carded(contribution: Contribution): string {
    const said = [...contribution.glances, ...contribution.checks]
        .map((name) => CARDED[name])
        .find((line) => line !== undefined);
    return said ?? (contribution.outline ? 'Not built yet' : 'Nothing read yet');
}

/** The page the demo world writes for an extension, when it keeps a history the demo world draws. */
export function recorded(contribution: Contribution): ((asked: Asked) => PageDocument) | undefined {
    return contribution.histories
        .map((history) => KEPT[history])
        .find((page) => page !== undefined);
}

/** The page of the extension that declares a check, when the program lists one. */
export function checked(
    contributions: readonly Contribution[],
    check: string,
): Declared | undefined {
    return declared(contributions).find((known) => known.contribution.checks.includes(check));
}
