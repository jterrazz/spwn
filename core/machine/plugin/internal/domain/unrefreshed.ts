// value: a line without the user and password an address may hold.
function bare(line: string): string {
    return line.trim().replaceAll(/\/\/[^/\s]*@/gu, '//');
}

// value: a line apt prints of one file it asked for, with no size: `Hit:1 http://... noble InRelease`.
const asked = /^(?<how>Hit|Get|Err):\d+ (?<what>.+?)(?: \[[^\]]*\])?$/u;

// value: the words apt gives, in the language of the script, when a source gave no answer of its own: a name with no
// address, no connection, or a server in trouble (5xx). Any other reason is the word of a source that answered.
const unanswered =
    /^(?:5\d\d|Cannot initiate the connection|Connection (?:failed|timed out)|Could not (?:connect|resolve)|Something wicked happened resolving|System error resolving|Temporary failure resolving|Unable to connect)\b/u;

type Line = { readonly how: string; readonly what: string; readonly reason: string };

function linesOf(said: readonly string[]): readonly Line[] {
    return said.flatMap((line, at) => {
        const { how = '', what = '' } = asked.exec(line)?.groups ?? {};
        return how === '' ? [] : [{ how, reason: bare(said[at + 1] ?? ''), what }];
    });
}

// value: the lines of the sources that did not answer at all: nothing came of their release, and apt names no answer.
function silentOf(lines: readonly Line[]): readonly Line[] {
    const came = new Set(lines.filter((line) => line.how !== 'Err').map((line) => line.what));
    return lines.filter(
        (line) =>
            line.how === 'Err' &&
            line.what.endsWith('Release') &&
            !came.has(line.what) &&
            unanswered.test(line.reason),
    );
}

// invariant: why a refresh of apt's lists is no refresh, empty when it is one, in apt's own words. apt ends well (0) on an archive it
// could not reach, or whose signature it refused, and keeps the old lists, so what it printed is read too: a refresh
// that reached no source, one a source answered and apt refused, or one that lost a list, is a failure. A source that
// did not answer at all beside others that did, as one the owner added and left, is not: its lists stand as they are,
// and the plan says their age (`agedOf`).
export function unrefreshed(exit: number, said: readonly string[]): string {
    const lines = linesOf(said);
    const lost = lines.filter((line) => line.how === 'Err');
    const silent = silentOf(lines);
    const reached = lines.some((line) => line.how !== 'Err');
    const counts = lost.find((line) => !reached || !silent.includes(line));
    const why = counts === undefined ? '' : `${bare(counts.what)}: ${counts.reason}`;
    if (exit === 0) {
        return why;
    }
    if (exit === 124) {
        return 'it had not ended after 30 minutes, and was stopped';
    }
    if (exit === 137 || exit === 143) {
        return 'apt was killed before it ended';
    }
    const told = said.find((line) => line.startsWith('E: '));
    const first = lost[0] === undefined ? '' : `${bare(lost[0].what)}: ${lost[0].reason}`;
    const last = told === undefined ? `apt-get update (exit ${String(exit)})` : bare(told.slice(3));
    return why || (told === undefined ? first : '') || last;
}

// value: a source as the refresh dates it: its address and its suite, without the file apt asked it for.
const source = / (?:InRelease|Release|Release\.gpg)$/u;

const day = 86_400;

// value: what a plan says of the lists of the sources that did not answer, once they are older than a day, by the
// oldest: one line, whatever their number. A source never read has no list, so nothing is said of it.
export function agedOf(said: readonly string[], machine: string): string {
    const seen = new Map(
        said.flatMap((line) => {
            const { ago, what = '' } = /^Seen:(?<ago>\d+) (?<what>.+)$/u.exec(line)?.groups ?? {};
            return ago === undefined ? [] : [[what, Number(ago)] as const];
        }),
    );
    const old = silentOf(linesOf(said))
        .map((line) => line.what.replace(source, ''))
        .map((what) => ({ ago: seen.get(what) ?? 0, what: bare(what) }))
        .filter((one) => one.ago > day);
    if (old.length === 0) {
        return '';
    }
    const days = Math.floor(Math.max(...old.map((one) => one.ago)) / day);
    const age = days === 1 ? '1 day' : `${String(days)} days`;
    const names = old.map((one) => one.what).join(', ');
    return `the package list of ${names} on ${machine} is ${age} old: it could not be refreshed`;
}

// value: how far apt says it is, from the last line of its progress (`dlstatus:25:36.5:Retrieving file 25 of 36`),
// written after a machine's name; that it waits, while no source has answered.
export function progressOf(output: string): string {
    const percent = /^dlstatus:\d+:(?<percent>\d+)/mu.exec(output)?.groups?.percent;
    return percent === undefined
        ? ', waiting for the package server to answer'
        : `, ${percent} % so far`;
}
