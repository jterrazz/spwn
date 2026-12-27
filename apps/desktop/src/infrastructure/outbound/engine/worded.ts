import type { Failure } from './watched.ts';

// value: the names the engine files its causes under, `machine` of `machine.unreachable`: what tells one from a host.
const FILED =
    'accounts activity automations awake call checks command configuration confirmation device engine example extension facts failure findings hypervisor image journal keychain library link machine machinefile memory navigation permissions plugins ports record rules servers setting settings setup storage system upkeep vault';

// value: a cause alone between two colons, as the engine spells it before its words; never a file or a host.
const CODE = new RegExp(
    `^(?:link\\.local|(?:${FILED.replaceAll(' ', '|')})\\.(?!(?:db|env|json|local|md|sh|toml|ts|txt|ya?ml)$)[a-z]+(?:-[a-z]+)*)$`,
    'u',
);

// value: the mark of a plan or of an image, which a person neither reads nor types in the window.
const DIGEST = /(?<![\w./-])(?=[a-f]*\d)(?=\d*[a-f])[a-f\d]{12,64}(?![\w/-]|\.\w)/u;
const PINNED = /@sha256:[a-f\d]{64}(?!\w)| \([a-f\d]{12,64}\)/gu;

// value: what a terminal reads as colours or moves, and what turns the direction of a line: none is a word.
const MOVES = /(?!\s)\p{Cc}\[[\d;?]*[A-Za-z]/gu;
const UNSEEN = /(?!\s)\p{Cc}|\p{Cf}/gu;

// value: how the engine ends a question it asks again: the window has a button for it.
const CONFIRM = / Confirm with --seen [a-f\d]+ --yes\.$/u;

const VIRTUAL = 'Virtualization is not available on this hardware';

const capital = (said: string): string => `${said.charAt(0).toUpperCase()}${said.slice(1)}`;
const closed = (said: string): string => (/[!.?]$/u.test(said) ? said : `${said}.`);

// value: a word the engine marks, which is no command.
const MARKED = /`(?<word>[^`\s]+)`/gu;

const isCode = (one: string): boolean => CODE.test(one);
const isMark = (one: string): boolean => DIGEST.test(one.replaceAll(/`[^`]*`/gu, ''));

// invariant: a sentence is said whole or not at all: only a cause spelled before its words, and the mark pinned to a
// invariant: name, leave it. One that holds a mark anywhere else is not said, and what is left may be nothing.
export const plainWords = (said: string): string =>
    said
        .replaceAll(MOVES, '')
        .replaceAll(UNSEEN, '')
        .replaceAll(/\s+/gu, ' ')
        .trim()
        .replaceAll(MARKED, '$<word>')
        .replaceAll(PINNED, '')
        .split(': ')
        .filter((one) => !isCode(one))
        .join(': ')
        .split(/(?<=[!.?]) (?=[A-Z])/u)
        .filter((one) => !isMark(one))
        .join(' ');

// value: what the engine asks again, without the line only a terminal can type.
export const questioned = (said: string): string => said.replace(CONFIRM, '');

// value: the first thing to do, for the machine it was asked on; the rest is for whoever reads the command's own page.
function nextOf(repair: string, machine: string): string {
    const [first = ''] = plainWords(repair).split(/\. (?=[A-Z])|; /u);
    return machine === '' ? first : first.replaceAll('<machine>', machine);
}

// value: a refusal's reason as the engine gives it: its sentence, then what it met, which `known` already names or not.
export const reasonOf = (failure: Failure, known: readonly string[] = []): string =>
    [plainWords(failure.when), detailOf(failure, known)].filter((one) => one !== '').join(': ');

function detailOf({ said, subject, when }: Failure, known: readonly string[]): string {
    const detail = plainWords(said ?? subject ?? '');
    return known.includes(detail) || when.includes(detail) ? '' : detail;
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
    const why = reasonOf(failure, known);
    const next = failure.repair === undefined ? '' : nextOf(failure.repair, known[0] ?? '');
    return [why === '' ? 'It could not be done' : why, next]
        .filter((one) => one !== '')
        .map((one) => closed(capital(one)))
        .join(' ');
}
