// value: one step of a repair: its words, then the line to run, when it has one.
export type Step = { readonly run?: string; readonly said?: string };

// value: a repair in the two halves a person reads: what to do first, and what is left if that is not enough.
export type Repair = { readonly first: readonly Step[]; readonly rest: readonly Step[] };

const ENDED = /(?<=[.!?])\s+/u;

// value: words freed of what joined them to the command before them.
const freed = (words: string): string => {
    const said = words.replace(/^[\s,.;:]+/u, '').trim();
    return `${said.charAt(0).toUpperCase()}${said.slice(1)}`;
};

// value: a command joins the words before it, or stands alone.
function run(steps: Step[], line: string): void {
    const last = steps.at(-1);
    if (last === undefined || last.run !== undefined) {
        steps.push({ run: line });
    } else {
        steps[steps.length - 1] = { ...last, run: line };
    }
}

function tell(sentences: Step[][], part: string, after: boolean): void {
    for (const [nth, sentence] of part.split(ENDED).entries()) {
        if (nth > 0) {
            sentences.push([]);
        }
        const said = after && nth === 0 ? freed(sentence) : sentence.trim();
        if (said !== '') {
            sentences.at(-1)?.push({ said });
        }
    }
}

// value: a line a person can run: a program, then what it is given, with nothing left to fill in. A lone word is a name.
const LINE = /^[a-z][\w./-]* [^<>\p{Cc}\p{Cf}]+$/u;

export const isLine = (words: string): boolean => LINE.test(words);

// invariant: a command stands between backticks, as the engine writes it, and no sentence ends inside one.
export function repairOf(text: string): Repair {
    if (text.split('`').length % 2 === 0) {
        return { first: [{ said: text }], rest: [] };
    }
    const parts = text
        .replaceAll(/`(?<words>[^`]*)`/gu, (whole, words: string) =>
            isLine(words) ? whole : words,
        )
        .split('`');
    const sentences: Step[][] = [[]];
    for (const [at, part] of parts.entries()) {
        if (at % 2 === 1) {
            run(sentences.at(-1) ?? [], part);
        } else {
            tell(sentences, part, at > 0);
        }
    }
    const [first = [], ...rest] = sentences.filter((steps) => steps.length > 0);
    return { first, rest: rest.flat() };
}
