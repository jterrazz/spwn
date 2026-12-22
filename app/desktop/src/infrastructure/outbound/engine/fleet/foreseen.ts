import type { Change } from '../../../../application/fleet/changed.ts';
import type {
    Brought,
    Foreseen,
    Unknown,
    Written,
} from '../../../../application/fleet/foreseen.ts';
import type { Fleet } from '../../../../application/fleet/gateway.ts';
import type { Attempt } from '../../../../application/fleet/read.ts';
import { once } from '../deadline.ts';
import type { Link } from '../watched.ts';
import { everyOf, isObject, textOf } from './asked.ts';
import { plannedOf, previewOf } from './choices.ts';

type Mine = (id: string) => boolean;

const word = (value: unknown): string | undefined =>
    typeof value === 'string' ? value : undefined;

// value: the system an image is made of, by the name its own file has in the Library. A name that says none is asked
// value: for Linux, and what it does not say is left out.
function targetOf(image: string | undefined): Readonly<Record<string, string>> {
    const said = /^(?<system>debian|ubuntu)(?:-(?<release>\d+(?:\.\d+)?))?$/u.exec(image ?? '');
    const { release, system = 'linux' } = said?.groups ?? {};
    return { system, ...(release === undefined ? {} : { release }) };
}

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
    if (!plugins || !steps || !unknown || !notices) {
        return;
    }
    return {
        coverable: answer.coverable,
        digest,
        notices,
        plugins,
        steps,
        unknown,
    };
}

// invariant: a preview that is refused, late or of another shape is none, and the job is then set up as it is without.
export async function foreseenOf(
    link: Link,
    file: string,
    image: string | undefined,
    attempt?: Attempt,
): Promise<Foreseen | undefined> {
    const input = { machinefile: file, ...targetOf(image) };
    const told = await once(link, { call: 'machinefile.preview', input, word: {} }, attempt);
    return told.kind === 'answer' ? foreseen(told.answer, file) : undefined;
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
