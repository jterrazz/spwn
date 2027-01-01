import type { Change } from '../../../../application/fleet/changed.ts';
import type {
    Brought,
    Foreseen,
    Gives,
    Unknown,
    Written,
} from '../../../../application/fleet/foreseen.ts';
import type { CreationDefaults, Fleet } from '../../../../application/fleet/gateway.ts';
import type { Attempt } from '../../../../application/fleet/read.ts';
import { once } from '../deadline.ts';
import type { Link } from '../watched.ts';
import { everyOf, isObject, textOf } from './asked.ts';
import { plannedOf, previewOf } from './choices.ts';
import { writtenOf } from './defaults.ts';

type Mine = (id: string) => boolean;

const word = (value: unknown): string | undefined =>
    typeof value === 'string' ? value : undefined;

function brought(value: unknown): Brought | undefined {
    const name = textOf(value, 'name');
    if (name === undefined || !isObject(value) || typeof value.admin !== 'boolean') {
        return;
    }
    const versions = everyOf(value.packages, (one) => textOf(one, 'version'));
    const fetches = everyOf(value.fetches, word);
    return versions && fetches ? { name, versions, admin: value.admin, fetches } : undefined;
}

function written(value: unknown): undefined | Written {
    const does = textOf(value, 'does');
    const run = textOf(value, 'run');
    return does === undefined || run === undefined || !isObject(value)
        ? undefined
        : { does, run, root: value.root === true };
}

const SCOPE = /^record scopes (?<scope>\S+)\s*$/u;
const PROTECTION = /^record protected (?<held>true|false)\s*$/u;

// value: whether a step gives the computer something to ask of Spwn, or protects it: by its key, or by what it records.
const isGift = (value: unknown): boolean =>
    ['protected', 'spwn'].includes(textOf(value, 'key') ?? '') ||
    /^record\s/u.test(textOf(value, 'run') ?? '');

// invariant: what a press gives is read from the steps it covers. One that cannot be read leaves no preview at all, so
// invariant: no press covers what the sheet could not name.
function gives(steps: unknown): Gives | undefined {
    const gifts = everyOf(Array.isArray(steps) ? steps.filter(isGift) : undefined, (value) => {
        const run = textOf(value, 'run') ?? '';
        const scope = SCOPE.exec(run)?.groups?.scope;
        const held = PROTECTION.exec(run)?.groups?.held;
        return scope === undefined && held === undefined ? undefined : { held, scope };
    });
    return (
        gifts && {
            protection: gifts.some(({ held }) => held === 'true'),
            scopes: gifts.flatMap(({ scope }) => (scope === undefined ? [] : [scope])),
        }
    );
}

const row = (value: unknown): string | undefined => textOf(value, 'says');

function unread(value: unknown): undefined | Unknown {
    const says = row(value);
    return says === undefined ? undefined : { kind: textOf(value, 'kind') ?? '', says };
}

function foreseen(answer: unknown, file: string): Foreseen | undefined {
    const digest = textOf(answer, 'digest') ?? '';
    if (
        !isObject(answer) ||
        answer.file !== file ||
        digest === '' ||
        typeof answer.coverable !== 'boolean'
    ) {
        return;
    }
    const plugins = everyOf(answer.plugins, brought);
    const steps = everyOf(answer.steps, written);
    const unknown = everyOf(answer.unknown, unread);
    const notices = everyOf(answer.notices ?? [], row);
    const given = gives(answer.steps);
    if (!given || !plugins || !steps || !unknown || !notices) {
        return;
    }
    return {
        coverable: answer.coverable,
        digest,
        gives: given,
        notices,
        plugins,
        steps,
        unknown,
    };
}

// invariant: the engine reads the system from the file and its image, so the window names none.
// invariant: a preview that is refused, late or of another shape is none, and the job is then set up as it is without.
export async function previewedOf(
    link: Link,
    file: string,
    attempt?: Attempt,
): Promise<undefined | { readonly defaults: CreationDefaults; readonly foreseen: Foreseen }> {
    const input = { machinefile: file };
    const told = await once(link, { call: 'machinefile.preview', input, word: {} }, attempt);
    const answer = told.kind === 'answer' ? told.answer : undefined;
    const seen = foreseen(answer, file);
    return seen && { defaults: writtenOf(answer), foreseen: seen };
}

// invariant: a row of `changes` counts only at the place of the sentence it repeats; without it the sentence stands alone.
function changesOf(held: Readonly<Record<string, unknown>>): readonly Change[] | undefined {
    const rows: readonly unknown[] = Array.isArray(held.changes) ? held.changes : [];
    return everyOf(held.differences, word)?.map((says, index) => {
        const same = textOf(rows[index], 'says') === says ? rows[index] : undefined;
        return { kind: textOf(same, 'kind') ?? '', about: textOf(same, 'about') ?? '', says };
    });
}

// invariant: the engine alone says whether a real plan is the one previewed. Its plan is read as any plan is.
export function coveredOf(link: Link, mine: Mine): NonNullable<Fleet['covered']> {
    return async (machine, { digest, press }, attempt) => {
        if (!mine(machine)) {
            throw new Error('Select a change on a local machine.');
        }
        const input = { machine, press, preview: digest };
        const told = await once(link, { call: 'machinefile.covered', input, word: {} }, attempt);
        const answer = told.kind === 'answer' ? told.answer : undefined;
        const held = isObject(answer) ? answer : {};
        const plan = plannedOf(
            told.kind === 'answer' ? { ...told, answer: held.plan } : told,
            machine,
        );
        const differences = changesOf(held);
        const same = held.machine === machine && held.preview === digest;
        if (!same || !differences || textOf(held.plan, 'machine') !== machine) {
            throw new Error('Spwn could not compare the plan with what you saw.');
        }
        return { covered: held.covered === true && differences.length === 0, differences, plan };
    };
}

// value: the plan of a computer, on its own and held to the preview its owner saw.
export const plansOf = (link: Link, mine: Mine): Pick<Fleet, 'covered' | 'preview'> => ({
    covered: coveredOf(link, mine),
    preview: previewOf(link, mine),
});
