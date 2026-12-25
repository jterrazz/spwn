import type { Failure } from './watched.ts';

// value: the name of a cause as the engine spells it before its words, never the name of a file.
const CODE =
    /(?<![\w./-])[a-z]+\.(?!(?:env|json|local|md|sh|toml|ts|txt|ya?ml):)[a-z]+(?:-[a-z]+)*:? */gu;
const CODED = /^[a-z]+\.[a-z]+(?:-[a-z]+)*$/u;

// value: the mark of a plan, which a person neither reads nor types in the window.
const DIGEST = /(?<!\w)(?=[a-f]*\d)[a-f\d]{12,64}(?!\w)/gu;

// value: how the engine ends a question it asks again: the window has a button for it.
const CONFIRM = / Confirm with --seen [a-f\d]+ --yes\.$/u;

const VIRTUAL = 'Virtualization is not available on this hardware';

const capital = (said: string): string => `${said.charAt(0).toUpperCase()}${said.slice(1)}`;
const closed = (said: string): string => (/[!.?]$/u.test(said) ? said : `${said}.`);

// value: a word the engine marks, which is no command.
const MARKED = /`(?<word>[^`\s]+)`/gu;

// invariant: a command stays whole between its backticks; the names of causes and the marks of plans leave the rest.
export const plainWords = (said: string): string =>
    said
        .replaceAll(MARKED, '$<word>')
        .split(/(?<command>`[^`]*`)/u)
        .map((part) =>
            part.startsWith('`') ? part : part.replaceAll(CODE, '').replaceAll(DIGEST, ''),
        )
        .join('')
        .replaceAll(/\s+/gu, ' ')
        .replaceAll(/ (?=[,.:;])/gu, '')
        .trim();

// value: what the engine asks again, without the line only a terminal can type.
export const questioned = (said: string): string => said.replace(CONFIRM, '');

// value: the first thing to do, for the machine it was asked on; the rest is for whoever reads the command's own page.
function nextOf(repair: string, machine: string): string {
    const [first = ''] = plainWords(repair).split(/\. (?=[A-Z])|; /u);
    return machine === '' ? first : first.replaceAll('<machine>', machine);
}

function detailOf({ said, subject, when }: Failure, known: readonly string[]): string {
    const detail = plainWords(said ?? subject ?? '');
    return known.includes(detail) || CODED.test(detail) || when.includes(detail) ? '' : detail;
}

// invariant: a refusal keeps its reason and its next step as the engine gives them, each a sentence. `known` is what
// invariant: the act already names, which is not said a second time.
export function worded(failure: Failure, known: readonly string[] = []): string {
    if (
        [failure.when, failure.subject, failure.said].some((one) => one?.includes(VIRTUAL) === true)
    ) {
        return `${VIRTUAL}. Choose a Mac with virtualization support.`;
    }
    if (failure.holds !== undefined) {
        return worded(failure.holds, known);
    }
    const detail = detailOf(failure, known);
    const why = [plainWords(failure.when), detail].filter((one) => one !== '').join(': ');
    const next = failure.repair === undefined ? '' : nextOf(failure.repair, known[0] ?? '');
    return [why, next]
        .filter((one) => one !== '')
        .map((one) => closed(capital(one)))
        .join(' ');
}
