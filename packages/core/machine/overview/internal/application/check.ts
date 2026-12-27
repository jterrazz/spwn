import { typed } from '../../../../kernel/program/typed.ts';
import type { Check } from '../../../../plugin/manifest.ts';
import { asExpected, check, needsALook, unknown } from '../../contract/rows.ts';
import type { Row } from '../../contract/rows.ts';
import type { Giver } from './gateway/checks.ts';
import type { Answered, Reading } from './reads/reading.ts';
import { readings } from './reads/registry.ts';
import { matched, problem } from './reads/tool.ts';

// value: a check as a machine is asked it: the words it runs, each a read, and how their answers are judged against
// the value a file expects.
export type Asked = Pick<Reading, 'accepts' | 'asks' | 'meets' | 'value'>;

// invariant: an unsuccessful tool can never establish a pass. Existing text diagnostics
// can still report an explicit mismatch, while a structured value must match the complete result.
function declared(read: readonly string[], values: Readonly<Record<string, string>>): Asked {
    const named = Object.keys(values);
    return {
        accepts: (want) => (named.includes(want) ? '' : `one of ${named.join(', ')}`),
        asks: [read],
        meets: (have, want) => have === want,
        value: ([answer]) => matched(answer, values),
    };
}

// invariant: only gh's precise signed-out diagnostic on stderr earns a repair.
// A failed request can also print the details of an account on stdout.
function github(answer: (Answered & { readonly errors?: string }) | undefined): string | undefined {
    if (answer?.exit === 0 && /^\s*✓ Logged in to \S+ account /mu.test(answer.output)) {
        return 'signed-in';
    }
    if (
        answer?.exit === 1 &&
        answer.output.trim() === '' &&
        answer.errors?.trim() ===
            'You are not logged into any GitHub hosts. To log in, run: gh auth login'
    ) {
        return 'signed-out';
    }
    return undefined;
}

// invariant: a read this build holds under a check's name is the one that check is read by, whatever its plugin
// declares: no file replaces a read compiled here. Otherwise a check is asked by the read it names, and one that
// names none is not read.
export function askedOf(given: Check): Asked | undefined {
    const held = readings.get(given.name);
    if (held !== undefined) {
        return held;
    }
    const { read, values } = given;
    if (read === undefined || values === undefined) {
        return undefined;
    }
    const asked = declared(read, values);
    return given.name === 'github-auth' && read.join(' ') === 'gh auth status'
        ? { ...asked, value: ([answer]) => github(answer) }
        : asked;
}

// invariant: the setting supplies the expectation. No check declaration or plugin read can override it.
export const firewall: Check = {
    name: 'firewall',
    summary: 'Whether the firewall of macOS is on.',
    fix: 'Turn on the firewall in System Settings, Network, Firewall.',
};

// value: the source that ships with the program, as a Library name says it: the only one whose plugins name the words
// a machine runs to read a check.
const carried = '@spwn/';

// value: a check of the store, whose fix shows the commands of the program that runs.
function filled(given: Check): Check {
    return { ...given, fix: typed(given.fix) };
}

// invariant: a check is given by one plugin of the Library, and nothing shadows another: a name two plugins give is
// refused with both named, never settled by an order between them, so no source answers for a check of the store. The
// words a machine runs to read a check, run with no plan and no consent at every read, are only ever those of this
// build or of a plugin of the store the program carries: a plugin of any other source that names a `read` is refused,
// not run, and so is one that names a `read` under a name this build reads itself.
export function givenBy(name: string, givers: readonly Giver[]): Check | undefined {
    const [first, second] = givers;
    if (first === undefined) {
        return undefined;
    }
    if (name === firewall.name) {
        throw new TypeError('declare firewall under settings to read its state');
    }
    if (second !== undefined) {
        throw new TypeError(
            `the check ${name} is given by ${givers.map((one) => one.plugin).join(' and ')}: one plugin of the Library gives a check, and none answers for another's`,
        );
    }
    const { plugin } = first;
    // invariant: a plugin of another source is a person's, and its words are kept.
    const given = plugin.startsWith(carried) ? filled(first.check) : first.check;
    if (given.read === undefined) {
        return given;
    }
    if (readings.has(name)) {
        throw new TypeError(
            `the check ${name} of ${plugin} names its own read, and this build holds the read of that name: no file replaces it`,
        );
    }
    if (!plugin.startsWith(carried)) {
        throw new TypeError(
            `the check ${name} of ${plugin} names its own read: only a plugin of the store Spwn carries (\`@spwn/<name>\`) names the words a machine runs to read a check`,
        );
    }
    return given;
}

// value: why a file may not expect a value of a check, empty when it may.
export function refusalOf(name: string, want: string, given: Check | undefined): string {
    if (given === undefined) {
        return `no plugin of the Library gives the check ${name}`;
    }
    const asked = askedOf(given);
    if (asked === undefined) {
        return `the check ${name} names no read, and this build holds none under that name`;
    }
    const write = asked.accepts(want);
    return write === '' ? '' : `the check ${name} never answers ${want}: write ${write}`;
}

function signinOf(given: Check, want: string, have: string): { readonly signin?: string } {
    const { 'sign-in': signin } = given;
    return signin !== undefined && want === 'signed-in' && have === 'signed-out' ? { signin } : {};
}

// invariant: a read is quoted by its words, but for one a shell runs from a script: a row never holds a whole script.
function asker(words: readonly string[]): string {
    return words[0]?.endsWith('sh') === true && words[1] === '-c'
        ? 'the script that reads it'
        : `\`${words.join(' ')}\``;
}

// invariant: a check row is one of three: the value read is the one expected, it is another, or nothing was read. Only
// a check that needs a look carries the sentence that brings it back, and only one that wants `signed-in` and reads
// `signed-out` the key of its service: one that reads anything else is not mended by signing in.
export function judge(given: Check, want: string, answers: readonly Answered[], at: Date): Row {
    const head = { item: given.name, kind: check, want };
    const asked = askedOf(given);
    const have = asked?.value(answers, at);
    const why =
        given.read === undefined
            ? undefined
            : problem(given.read, answers[0], have !== undefined && have !== want);
    if (why !== undefined) {
        return { ...head, state: unknown, why };
    }
    if (asked === undefined || have === undefined) {
        const [first] = asked?.asks ?? [];
        return {
            ...head,
            state: unknown,
            why:
                given.name === 'disk-encrypted'
                    ? 'FileVault could not be verified on the host. Check host access.'
                    : first === undefined
                      ? 'this build holds no read for it'
                      : `${asker(first)} did not say it`,
        };
    }
    return asked.meets(have, want, at)
        ? { ...head, have, state: asExpected }
        : { ...head, fix: given.fix, have, state: needsALook, ...signinOf(given, want, have) };
}
