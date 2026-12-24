import { pasted } from '../../../../kernel/command/pasted.ts';
import { program } from '../../../../kernel/configuration/place.ts';
import { shownAddresses } from '../../../../kernel/secret/address.ts';

// value: a line whose addresses are said as an address is shown.
function bare(line: string): string {
    return shownAddresses(line.trim());
}

// value: a line apt prints of one file it asked for, with no size: `Hit:1 http://... noble InRelease`.
const asked = /^(?<how>Hit|Get|Err):\d+ (?<what>.+?)(?: \[[^\]]*\])?$/u;

// value: the words apt gives, in the language of the script, when a source gave no answer of its own: a name with no
// address, no connection, or a server in trouble (5xx). Any other reason is the word of a source that answered.
const unanswered =
    /^(?:5\d\d|Cannot initiate the connection|Connection (?:failed|timed out)|Could not (?:connect|resolve)|Something wicked happened resolving|System error resolving|Temporary failure resolving|Unable to connect)\b/u;

// value: those of them that say apt never had a connection to the server, in the words awk reads too: a server that
// connected and went quiet is slow, not dead, and a name that was not found is said at once, or for now.
export const unreached = [
    'Cannot initiate the connection',
    'Could not connect',
    'Unable to connect',
] as const;

// value: how long a plan passes over a server found silent, in seconds.
export const kept = 3600;

// value: the address a refresh gives a server found silent less than an hour ago: this machine, where nothing listens.
export const nowhere = '127.0.0.1:1';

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

// invariant: the last word on a file decides. apt asks a list that no Release describes under each form it can have, and
// says each form that is not there as lost before the one it read; and it says as lost a file it got, then refused.
function lostOf(lines: readonly Line[]): readonly Line[] {
    const last = new Map(lines.map((line) => [line.what, line]));
    return [...last.values()].filter((line) => line.how === 'Err');
}

// value: the lost line that makes a refresh none: the first of a source that answered, or, when no source did, the first
// of one that was asked rather than passed over.
function countingOf(lines: readonly Line[], lost: readonly Line[]): Line | undefined {
    if (lines.every((line) => line.how === 'Err')) {
        return lost.find((line) => !line.reason.includes(nowhere)) ?? lost[0];
    }
    const silent = silentOf(lines);
    return lost.find((line) => !silent.includes(line));
}

// invariant: why a refresh of apt's lists is no refresh, empty when it is one, in apt's own words. apt ends well (0) on an archive it
// could not reach, or whose signature it refused, and keeps the old lists, so what it printed is read too: a refresh
// that reached no source, one a source answered and apt refused, or one that lost a list, is a failure. A source that
// did not answer at all beside others that did, as one the owner added and left, is not: its lists stand as they are,
// and the plan says their age (`staleOf`).
export function unrefreshed(exit: number, said: readonly string[]): string {
    const lines = linesOf(said);
    const lost = lostOf(lines);
    const counts = countingOf(lines, lost);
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

// value: how long ago each list was last fetched whole, in seconds, by the source it is of.
function seenOf(said: readonly string[]): ReadonlyMap<string, number> {
    return new Map(
        said.flatMap((line) => {
            const { ago, what = '' } = /^Seen:(?<ago>\d+) (?<what>.+)$/u.exec(line)?.groups ?? {};
            return ago === undefined ? [] : [[what, Number(ago)] as const];
        }),
    );
}

// value: how long ago each server the refresh passed over was found silent, in seconds, by its address.
function overOf(said: readonly string[]): ReadonlyMap<string, number> {
    return new Map(
        said.flatMap((line) => {
            const { ago, server = '' } =
                /^Over:(?<ago>\d+) (?<server>https?:\/\/[\w.-]+)$/u.exec(line)?.groups ?? {};
            return ago === undefined ? [] : [[server, Number(ago)] as const];
        }),
    );
}

// value: the server of a source, with no user, password or port.
function serverOf(what: string): string {
    const { host = '', scheme = '' } =
        /^(?<scheme>https?:\/\/)(?:[^/\s]*@)?(?<host>[\w.-]+)/u.exec(what)?.groups ?? {};
    return `${scheme}${host}`;
}

function counted(number: number, one: string): string {
    return number === 1 ? `1 ${one}` : `${String(number)} ${one}s`;
}

function notAsked(server: string, ago: number, machine: string): string {
    const since = ago < 60 ? 'less than a minute' : counted(Math.floor(ago / 60), 'minute');
    const left = counted(Math.max(1, Math.ceil((kept - ago) / 60)), 'minute');
    return `${server} was not asked for its package lists on ${machine}: it did not answer ${since} ago. It is asked again in ${left}, or now by \`${program} plugins update --on ${pasted(machine)}\``;
}

// value: what a plan says of the sources whose lists are not of now: each server it passed over, whatever the age of its
// lists; then, in one line, the lists over a day old, by the oldest, whose source was asked and did not answer. A
// source never read has no list, so its age is not said.
export function staleOf(said: readonly string[], machine: string): readonly string[] {
    const seen = seenOf(said);
    const over = overOf(said);
    const passed = Array.from(over, ([server, ago]) => notAsked(server, ago, machine));
    const old = silentOf(linesOf(said))
        .map((line) => line.what.replace(source, ''))
        .filter((what) => !over.has(serverOf(what)))
        .map((what) => ({ ago: seen.get(what) ?? 0, what: bare(what) }))
        .filter((one) => one.ago > day);
    if (old.length === 0) {
        return passed;
    }
    const oldest = Math.max(...old.map((one) => one.ago));
    const age = counted(Math.floor(oldest / day), 'day');
    const names = old.map((one) => one.what).join(', ');
    return [
        ...passed,
        `the package list of ${names} on ${machine} is ${age} old: it could not be refreshed`,
    ];
}

// value: how far apt says it is, from the last line of its progress (`dlstatus:25:36.5:Retrieving file 25 of 36`),
// written after a machine's name; that it waits, while no source has answered or nothing came yet: apt says 0 while it
// waits for the last one, when the others had nothing new.
export function progressOf(output: string): string {
    const percent = /^dlstatus:\d+:(?<percent>\d+)/mu.exec(output)?.groups?.percent;
    return percent === undefined || percent === '0'
        ? ', waiting for a package server to answer'
        : `, ${percent} % so far`;
}
