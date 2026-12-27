import { alone, DOING, labelSaid, underwayOf } from '@spwn/core/extension/display';

import type { Operation } from './model.ts';

export { labelSaid, underwayOf };

// value: the act as a row says it: its verb, without the thing the machine's own page names, so that no column cuts it.
const brief = (words: string): string =>
    `${alone(words).replace(/(?<! (?:off|on)) (?:a|an|the) .+$/u, '')}…`;

// value: the word a row says of its own machine while an act of the window runs on it; the window edits a name alone.
export const rowWordOf = (name: string): string =>
    name === 'machines.edit' ? 'Renaming…' : brief(DOING[name] ?? 'Working');

// value: the word of an act already said in words, in a row that names what it is on beside it.
export function rowSaid(label: string, named: readonly string[]): string {
    const words = label.replace(/…$/u, '');
    const name = named.find((one) => one !== '' && words.endsWith(` ${one}`));
    return brief(name === undefined ? words : words.slice(0, -name.length - 1));
}

// value: an act already said in words, its last word being the id of what it is on, which has no space, said by name.
export const actNamed = (label: string, name: (id: string) => string): string =>
    label.replace(/(?<id>[^\s…]+)(?=…?$)/u, (id) => name(id));

const WAITS = 'wait for ';
const ANOTHER = 'another act';

// invariant: a step that waits for another act says that act in words, those the engine wrote or, of a Mac that still
// names the call, its own.
export function stepSaid(step: string): string {
    const act = step.startsWith(WAITS) ? step.slice(WAITS.length) : '';
    if (act.startsWith(ANOTHER)) {
        return `Waiting for ${act}`;
    }
    const said = labelSaid(act);
    return said === act ? step : `Waiting for ${ANOTHER}: ${said}`;
}

// value: what an act that turns a machine off also ends: a sign-in that waits there at its page.
export const endsWith = (operations: readonly Operation[], id: string): string =>
    operations.some(
        (one) => one.target === id && one.ended === undefined && one.shown !== undefined,
    )
        ? 'The sign-in under way ends with it.'
        : '';
