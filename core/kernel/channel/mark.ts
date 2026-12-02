import { createHash } from 'node:crypto';

import { byBytes, marshal } from '../call/json.ts';
import { label } from '../schema/schema.ts';
import type { Shape } from '../schema/schema.ts';
import { wireShape } from '../schema/shape.ts';
import type { Call, Description } from './of.ts';
import { shapeOf } from './read.ts';
import { fieldsOf, flag, list, parsed, text } from './strict.ts';

// value: the format of a mark: a mark of another format is another mark, so a change in how marks are taken is a
// difference two builds see.
const marking = 'spwn channel 1\n';

function sorted(names: readonly string[]): string[] {
    return names.toSorted(byBytes);
}

// value: a list as Go writes a slice never made when it holds nothing: `null`.
function orNull<T>(items: readonly T[]): null | readonly T[] {
    return items.length === 0 ? null : items;
}

// value: the shape with every word that describes it left out, its keys in their order, as the oracle's `bare`
// writes `schema.Shape`: its field names in Go's order.
function bare(shape: Shape): unknown {
    return {
        Form: shape.form,
        Limits: shape.limits.map((one) => ({
            Rule: one.rule,
            Says: '',
            Pattern: one.pattern,
            Min: one.min,
        })),
        Words: shape.words
            .map((one) => ({ Value: one.value, Says: '' }))
            .toSorted((a, b) => byBytes(a.Value, b.Value)),
        Of: shape.of === null ? null : bare(shape.of),
        Noun: '',
        Says: '',
        Fields: shape.fields
            .toSorted((a, b) => byBytes(a.key, b.key))
            .map((one) => ({
                Key: one.key,
                Shape: bare(one.shape),
                Presence: one.presence,
                Default: one.default,
                Says: '',
                Role: label,
                Group: one.group,
            })),
        Groups: shape.groups
            .toSorted((a, b) => byBytes(a.id, b.id))
            .map((one) => ({ ID: one.id, Says: '', Arms: orNull(sorted(one.arms)) })),
        Rules: orNull(
            shape.rules
                .toSorted((a, b) => byBytes(a.id, b.id))
                .map((one) => ({ ID: one.id, At: one.at })),
        ),
    };
}

function call(one: Call): unknown {
    return {
        name: one.name,
        reads: bare(one.reads),
        answers: bare(one.answers),
        fails: orNull(sorted(one.fails)),
        confirms: one.confirms,
        watches: one.watches,
    };
}

// invariant: the description two builds exchange is canonical: the words that describe a document (a sentence, a
// noun, a role) are left out, every list of keys is in the order of the keys, and the JSON holds no space, so the same
// channel is the same bytes on any build, whatever order it declares it in.
export function canonical(d: Description): string {
    return marshal({
        channel: d.channel,
        guard: d.guard,
        needs: sorted(d.needs),
        calls: d.calls.toSorted((a, b) => byBytes(a.name, b.name)).map((one) => call(one)),
    });
}

export function sum(written: string): string {
    return `sha256:${createHash('sha256').update(`${marking}${written}`).digest('hex')}`;
}

// invariant: a mark is taken from the canonical description and from nothing else, never written by hand.
export function mark(d: Description): string {
    return sum(canonical(d));
}

// value: a description as this build hands it to another, every word that describes it kept, as Go's `encoding/json`
// writes the oracle's `Description`: what `link.describe` answers.
export function writeDescription(d: Description): string {
    return marshal({
        channel: d.channel,
        guard: d.guard,
        needs: d.needs,
        calls: d.calls.map((one) => ({
            name: one.name,
            reads: wireShape(one.reads, 'null'),
            answers: wireShape(one.answers, 'null'),
            fails: one.fails,
            confirms: one.confirms,
            watches: one.watches,
        })),
    });
}

const callNames = ['name', 'reads', 'answers', 'fails', 'confirms', 'watches'];
const descriptionNames = ['channel', 'guard', 'needs', 'calls'];

// invariant: a description another build sends is read strictly, every key of it and of each shape a word this format
// holds, and nothing after it: the oracle's `channel.Strict` of a `Description`.
export function readDescription(written: string): Description {
    const fields = fieldsOf(parsed(written), descriptionNames, 'the description');
    return {
        calls: list(fields.get('calls'), 'calls', (item, at) => {
            const one = fieldsOf(item, callNames, at);
            return {
                answers: shapeOf(one.get('answers'), 'answers'),
                confirms: flag(one.get('confirms'), 'confirms'),
                fails: list(one.get('fails'), 'fails', text),
                name: text(one.get('name'), 'name'),
                reads: shapeOf(one.get('reads'), 'reads'),
                watches: flag(one.get('watches'), 'watches'),
            };
        }),
        channel: text(fields.get('channel'), 'channel'),
        guard: flag(fields.get('guard'), 'guard'),
        needs: list(fields.get('needs'), 'needs', text),
    };
}

// invariant: a description another build sends is read strictly and held to the mark it was announced with: bytes
// that do not hash to that mark are a lie, and are refused before a word of them is said.
export function verify(channel: string, announced: string, written: string): Description {
    const got = sum(written);
    if (got !== announced) {
        throw new Error(
            `the description of ${channel} does not hash to the mark it was announced with (${announced}, and it hashes to ${got})`,
        );
    }
    let d: Description;
    try {
        d = readDescription(written);
    } catch (error) {
        throw new Error(
            `the description of ${channel} is not a description: ${error instanceof Error ? error.message : String(error)}`,
            { cause: error },
        );
    }
    if (d.channel !== channel) {
        throw new Error(`the description announced as ${channel} describes ${d.channel}`);
    }
    if (canonical(d) !== written) {
        throw new Error(`the description of ${channel} is not written canonically`);
    }
    return d;
}
