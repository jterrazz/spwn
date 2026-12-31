import { recipes } from './recipes.ts';

export const head = 'kind: recipe\nname: soup\n';
export const steps = 'steps:\n    - boil: water\n';

// value: the growth no linear reading reaches and every quadratic one passes, halfway between 4 and 16 as they multiply.
export const linear = 8;

// value: a document as a hostile writer shapes it, at one size or at four times that size.
export type Shape = (times: number) => string;

function numbered(count: number, one: (i: number) => string, between: string): string {
    return Array.from({ length: count }, (_, i) => one(i)).join(between);
}

function tabs(times: number): string {
    return '\t'.repeat(100_000 * times);
}

function directed(count: number): string {
    return `${numbered(count, (i) => `%TAG !${i.toString(36)}! x`, '\n')}\n---\n${head}${steps}`;
}

// value: 100 kB of a document, or 400 kB at four times, each a way a naive reading turns quadratic: one long text, one
// long key that is no key, many keys, many items, a JSON line of many keys, deep nestings, many anchors, runs of tabs
// wherever a tab is written, comments, empty lines and marks of documents.
export const hostile: Readonly<Record<string, Shape>> = {
    'a list nested 250 deep on every line': (times) =>
        `${head}${steps}note:\n${`${'- '.repeat(250)}x\n`.repeat(200 * times)}`,
    'a long comment': (times) => `${head}${steps}# ${'c'.repeat(100_000 * times)}\n`,
    'a long key that is no key': (times) => `${head}${steps}${'a'.repeat(100_000 * times)}: x\n`,
    'a long text': (times) => `kind: recipe\nname: ${'a'.repeat(100_000 * times)}\n${steps}`,
    'a nesting as deep as the port reads': (times) =>
        `${head}${steps}note: ${'['.repeat(250)}${'a'.repeat(100_000 * times)}${']'.repeat(250)}\n`,
    'a quoted text of many lines': (times) =>
        `${head}${steps}note: "${'a\n  '.repeat(25_000 * times)}"\n`,
    'a run of tabs after a key': (times) => `${head}${steps}note:${tabs(times)}x\n`,
    'a run of tabs after a text': (times) => `${head}${steps}note: x${tabs(times)}\n`,
    'a run of tabs at the end': (times) => `${head}${steps}note:${tabs(times)}`,
    'a run of tabs inside a text': (times) => `${head}${steps}note: x${tabs(times)}y\n`,
    'a run of tabs inside brackets': (times) => `${head}${steps}tags: [a,${tabs(times)}b]\n`,
    'a run of tabs where a key may begin': (times) => `${head}${steps}${tabs(times)}note: x\n`,
    'a text of many empty lines': (times) =>
        `${head}${steps}note: |\n${'\n'.repeat(100_000 * times)}`,
    'blanks before a comment after every item': (times) =>
        `${head}${steps}tags: [${`a,${' '.repeat(500)}`.repeat(200 * times)}a]\n`,
    'brackets opened and never closed': (times) =>
        `${head}${steps}note: ${'[a, '.repeat(25_000 * times)}`,
    'lines of a tab alone': (times) => `${head}${steps}${'\t\n'.repeat(50_000 * times)}`,
    'lines of a tab and a comment': (times) =>
        `${head}${steps}#\n${'\t#\n'.repeat(33_000 * times)}`,
    'many anchors': (times) =>
        `${head}${steps}tags: [${numbered(10_000 * times, (i) => `&a${String(i)} x`, ', ')}]\n`,
    'many comments': (times) => `${head}${steps}${'  # c\n# d\n'.repeat(10_000 * times)}`,
    'many directives of tags': (times) => directed(7500 * times),
    'many items': (times) => `${head}${steps}tags: [${'x, '.repeat(33_000 * times)}x]\n`,
    'many keys': (times) =>
        `${head}${steps}${numbered(10_000 * times, (i) => `k${String(i)}: x`, '\n')}\n`,
    'many keys written twice': (times) => `${head}${steps}${'twice: x\n'.repeat(11_000 * times)}`,
    'many keys written with a question mark': (times) =>
        `${head}${steps}${'? a\n: b\n'.repeat(12_500 * times)}`,
    'many marks of a document': (times) => `${head}${steps}${'---\n'.repeat(25_000 * times)}`,
    'one JSON line of many keys': (times) =>
        `{"kind": "recipe", "name": "soup", "steps": [{"boil": "x"}], ${numbered(7500 * times, (i) => `"k${String(i)}": "é😀"`, ', ')}}`,
};

// value: 25,000 directives of tags, each handle a new one, or 100,000 at four times.
export const directives: Shape = (times) => directed(25_000 * times);

// value: 50,000 lines that write the same key, or 200,000, 1 MB, at four times.
export const rewritten: Shape = (times) => `${head}${steps}${'a: 1\n'.repeat(50_000 * times)}`;

// value: what is done with a document, answering the words it is refused with.
type Work = (raw: string) => readonly string[];

function parsed(raw: string): readonly string[] {
    return recipes.parse('hostile.yaml', raw)[2].sentences();
}

// value: what a work on the document costs the thread that does it, in milliseconds of that thread's processor
// time, with the words it refused: the other programs of a loaded host do not lengthen it, as they do the wall clock.
function timed(raw: string, work: Work): readonly [number, readonly string[]] {
    const start = process.threadCpuUsage();
    const refused = work(raw);
    const spent = process.threadCpuUsage(start);
    return [(spent.user + spent.system) / 1000, refused];
}

// value: under it a cost is mostly the grain of the clock, so a size that costs less counts as this much.
const grain = 5;
const rounds = { least: 2, most: 4 };

// value: how many times more a reading costs at four times the size: about 4 when it is linear, about 16 when it is
// quadratic, on a slow host as on a fast one, since both sizes are read by the same host in the same run; and the words
// refused at the larger size.
// invariant: a larger reading is compared with the two smaller ones beside it, the least of them, never with one of
// another moment: a host busy for a while slows both. The first round is never alone, so a parser still cold flatters
// none, and the least round is kept, since a collection of memory falls on some and a quadratic reading shows in all.
export function growth(shape: Shape, work: Work = parsed): readonly [number, readonly string[]] {
    const [one, four] = [shape(1), shape(4)];
    let [before] = timed(one, work);
    let grown = Number.POSITIVE_INFINITY;
    let said: readonly string[] = [];
    for (let round = 0; round < rounds.most && (round < rounds.least || grown > linear); round++) {
        const [took, refused] = timed(four, work);
        const [after] = timed(one, work);
        grown = Math.min(grown, took / Math.max(Math.min(before, after), grain));
        before = after;
        said = refused;
    }
    return [grown, said];
}

// value: how many readings of `JSON.parse` make one measure: one alone is within the grain of the clock.
const batch = 20;

// value: how many times more a reading of a JSON document costs than `JSON.parse` of the same bytes, in the same run on
// the same host: a parser that grew slower at every size shows here, where its growth stays that of a linear one.
export function besideJson(raw: string): number {
    let [ours, theirs] = [Number.POSITIVE_INFINITY, Number.POSITIVE_INFINITY];
    for (let round = 0; round < 5; round++) {
        ours = Math.min(ours, timed(raw, parsed)[0]);
        const start = process.threadCpuUsage();
        for (let again = 0; again < batch; again++) {
            JSON.parse(raw);
        }
        const spent = process.threadCpuUsage(start);
        theirs = Math.min(theirs, (spent.user + spent.system) / 1000 / batch);
    }
    return ours / theirs;
}
