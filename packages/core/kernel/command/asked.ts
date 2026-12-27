import { badInput } from '../call/call.ts';
import type { Meta } from '../call/call.ts';
import { compact, fold, keys, marshalMap, quote, twice } from '../call/json.ts';
import { spelledOf } from '../call/spelled.ts';
import { fieldsOf, flag, text } from './document.ts';
import { noTarget, twoTargets } from './modes.ts';

// value: a call asked of a program that runs in another process, as one line: its name, its input, the thing it is
// made on when a face names it apart, whether the yes was given, the text typed after `--confirm`, whether its
// plan is asked instead, and the mark of what the face showed when it asked. An input not given is the empty text.
// value: `attended` says that a person waits for the answer where they asked, so their going cancels a call that halts.
export type Asked = {
    readonly attended?: boolean;
    readonly call: string;
    readonly confirmed: boolean;
    readonly input: string;
    readonly planned: boolean;
    readonly seen?: string;
    readonly target: string;
    readonly typed: string;
};

const askedNames = [
    'call',
    'input',
    'target',
    'confirmed',
    'typed',
    'planned',
    'seen',
    'attended',
] as const;

// invariant: a line asked is read as Go decodes it: its input as it was written, the other fields by their kind, a
// field of another kind refused, and a key it does not name passed over.
export function askedOf(line: string): Asked {
    const fields = fieldsOf(line, askedNames);
    return {
        attended: flag(fields.attended, 'attended'),
        call: text(fields.call, 'call'),
        confirmed: flag(fields.confirmed, 'confirmed'),
        input: fields.input ?? '',
        planned: flag(fields.planned, 'planned'),
        seen: text(fields.seen, 'seen'),
        target: text(fields.target, 'target'),
        typed: text(fields.typed, 'typed'),
    };
}

// value: a key of the line written twice in any case, which `serve` refuses before any field is read.
export function writtenTwice(line: string): string | undefined {
    return twice(keys(line) ?? []);
}

// invariant: a line asked is written as Go writes its struct: its fields in their order, each left out when it is
// empty, and its input compacted.
export function askedLine(asked: Asked): string {
    const written = [
        `"call":${quote(asked.call)}`,
        asked.input === '' ? '' : `"input":${compact(asked.input)}`,
        asked.target === '' ? '' : `"target":${quote(asked.target)}`,
        asked.confirmed ? '"confirmed":true' : '',
        asked.typed === '' ? '' : `"typed":${quote(asked.typed)}`,
        asked.planned ? '"planned":true' : '',
        (asked.seen ?? '') === '' ? '' : `"seen":${quote(asked.seen ?? '')}`,
        asked.attended === true ? '"attended":true' : '',
    ];
    return `{${written.filter((one) => one !== '').join(',')}}`;
}

// value: the input a target is placed in: the one whose name is typed again to confirm the call, else the machine the
// call acts on, else its first argument that is never left out; none for a call made on nothing named.
function subject(meta: Meta): string {
    if (meta.names !== '') {
        return meta.names;
    }
    const machine = meta.inputs.find((one) => one.on);
    if (machine !== undefined) {
        return machine.name;
    }
    return meta.inputs.find((one) => one.argument && !one.optional && !one.rest)?.name ?? '';
}

// invariant: a target is the one place what a call is made on is named: it is placed in the input the declaration
// says the call is made on, and a call that takes none, or whose input already names one, is refused before it runs,
// so the thing a face showed is the thing acted on. The input is then written as Go writes a map, its keys sorted.
export function targeted(meta: Meta, input: string, target: string): string {
    if (target === '') {
        return input;
    }
    const named = subject(meta);
    if (named === '') {
        throw noTarget.of(spelledOf(meta.name));
    }
    const fields = input === '' || input.trim() === 'null' ? [] : keys(input);
    if (fields === undefined) {
        throw badInput.because(
            spelledOf(meta.name),
            new TypeError('json: the input is no document'),
        );
    }
    if (fields.some((one) => fold(one.key) === fold(named))) {
        throw twoTargets.of(spelledOf(meta.name));
    }
    return marshalMap([
        ...fields.map((one): readonly [string, string] => [one.key, one.raw]),
        [named, quote(target)],
    ]);
}
