import type { About } from '../../../../application/fleet/gateway.ts';
import type { Follow } from '../../../../application/fleet/read.ts';
import type { Link } from '../watched.ts';
import { askedOnce, everyOf, isObject, textOf } from './asked.ts';

const word = (one: unknown): string | undefined => (typeof one === 'string' ? one : undefined);

function skillOf(one: unknown): About['skills'][number] | undefined {
    const name = textOf(one, 'name');
    const summary = textOf(one, 'summary');
    return name === undefined || summary === undefined ? undefined : { name, summary };
}

// invariant: what an engine does not serve is left out, never guessed from the text of the file.
function shownOf(answer: unknown): About | undefined {
    if (!isObject(answer)) {
        return;
    }
    const names = everyOf(answer.names, word);
    const { start } = answer;
    const sample = textOf(start, 'sample');
    return (
        names && {
            names,
            skills: everyOf(answer.skills, skillOf) ?? [],
            waits: everyOf(isObject(start) ? start.waits : undefined, word) ?? [],
            ...(sample === undefined ? {} : { sample }),
        }
    );
}

export function aboutOf(link: Link, file: string): Follow<About> {
    return askedOnce(link, {
        call: 'library.show',
        input: { name: file },
        read: shownOf,
        what: 'a file of the Library',
    });
}
