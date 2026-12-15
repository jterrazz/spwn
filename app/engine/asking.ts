import { asksRoot } from '@spwn/core/engine/system';

import { installedAt } from './shipped.ts';

// invariant: the desktop app alone names the program that asks the owner the rights of an administrator: its own
// engine, on a Mac, by the file it runs with every link followed; an engine run from no app names none (ADR-035).
export function askpassOf(given: {
    readonly mac: boolean;
    readonly resolved: string | undefined;
}): string {
    const { mac, resolved } = given;
    return mac && resolved !== undefined && installedAt(resolved) !== undefined ? resolved : '';
}

// value: the question this program was started to ask the owner, when its words are that question alone, as sudo
// starts the program that asks; none for any other words.
export function questionOf(words: readonly string[]): string | undefined {
    const [only, ...rest] = words;
    return only !== undefined && rest.length === 0 && asksRoot(only) ? only : undefined;
}

// invariant: started with the question of the rights of a plan as its one word, this program is the one sudo runs to
// ask the owner (`SUDO_ASKPASS`): it asks the question as it was handed, writes what he typed, a line, for sudo alone,
// and ends 0; refused, unanswered or undrawn, it writes nothing and ends 1. Started with any other words it asks
// nothing and answers none, so the program runs as those words say.
export async function asking(
    words: readonly string[],
    given: {
        readonly ask: (question: string) => Promise<string | undefined>;
        readonly out: (text: string) => void;
    },
): Promise<number | undefined> {
    const question = questionOf(words);
    if (question === undefined) {
        return undefined;
    }
    const answer = await given.ask(question);
    if (answer === undefined) {
        return 1;
    }
    given.out(`${answer}\n`);
    return 0;
}
