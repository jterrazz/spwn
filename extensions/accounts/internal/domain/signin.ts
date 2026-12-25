export type State = 'expired' | 'signed-in' | 'signed-out' | 'unread';

export const signedIn: State = 'signed-in';
export const signedOut: State = 'signed-out';
export const expired: State = 'expired';
// value: the provider's program answered in a way its entry does not mark: nothing is said of the sign-in.
export const unread: State = 'unread';

// value: how the provider's program says a state that is not a sign-in: its exit status, and words it prints then.
export type Mark = {
    readonly exit: number;
    readonly says: string;
};

function marks(mark: Mark, exit: number, printed: string): boolean {
    return exit === mark.exit && printed.includes(mark.says);
}

// value: the longest name an account is kept with, counted once the name is held to letters of ASCII alone.
const longest = 64;

// value: how the tokens of the services a provider signs in to begin: a printed word that begins so is a secret.
const tokenShapes = [
    'gho_',
    'ghp_',
    'ghu_',
    'ghs_',
    'ghr_',
    'github_pat_',
    'npm_',
    'sk-',
    'xox',
    'eyJ',
];

// value: the shapes a token takes with no prefix, anywhere in a word: a UUID, as npm's older tokens are, and a run of
// 32 hex digits or more, as GitHub's classic tokens of 40 are.
const bareTokens = [/[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}/iu, /[\da-f]{32,}/iu];

const allowed = /^[\w.+@-]+$/u;

function tokenShaped(who: string): boolean {
    return (
        tokenShapes.some((shape) => who.startsWith(shape)) ||
        bareTokens.some((bare) => bare.test(who))
    );
}

// invariant: an address is never shown whole: its first letter, then where it is.
export function redacted(who: string): string {
    const at = who.indexOf('@');
    if (at < 1) {
        return who;
    }
    return `${who.slice(0, 1)}…${who.slice(at)}`;
}

// invariant: what a program printed is kept as an account only when it reads as one: one word of letters, digits and
// `.`, `_`, `-`, `+` or `@`, at most 64 of them, shaped like no token, prefixed or bare. Anything else is withheld
// whole, and an address is never shown whole: its first letter, then where it is.
export function account(printed: string): string {
    const who = printed.trim();
    if (who === '' || !allowed.test(who) || who.length > longest || tokenShaped(who)) {
        return '';
    }
    return redacted(who);
}

// invariant: the provider's own program decides: it exits 0 and prints the account when someone is signed in, and
// says nobody is, or that a sign-in no longer works, as its entry marks them. Any other answer is unread, never a
// state it did not say. Nothing it printed is kept but an account's name.
export function read(
    exit: number,
    printed: string,
    out: Mark,
    gone: Mark | undefined,
): readonly [State, string] {
    if (exit === 0) {
        return [signedIn, account(printed)];
    }
    if (gone !== undefined && marks(gone, exit, printed)) {
        return [expired, ''];
    }
    if (marks(out, exit, printed)) {
        return [signedOut, ''];
    }
    return [unread, ''];
}

// invariant: where an entry marks how its program says signed in, an exit 0 without those words says nothing.
export function unsaid(exit: number, printed: string, inside: Mark | undefined): boolean {
    return exit === 0 && inside !== undefined && !marks(inside, exit, printed);
}

// value: the exit a shell gives a command it finds no program for.
export const noProgram = 127;

// invariant: an unread sign-in says why by the provider's command and its exit alone, never by what it printed, which
// may hold a secret: the program is not on the machine, or it answered an exit its entry marks as no state.
export function unreadWhy(command: readonly string[], exit: number): string {
    if (exit === noProgram) {
        return `\`${command[0] ?? ''}\` is not on this machine, so nobody can be read as signed in`;
    }
    return `\`${command.join(' ')}\` answered exit ${String(exit)}, which its entry reads as neither signed in nor out`;
}

// value: whether nobody is signed in, so a sign-in has something to do.
export function isOut(state: State): boolean {
    return state === signedOut || state === expired;
}
