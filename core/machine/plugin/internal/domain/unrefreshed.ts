// value: a line without the user and password an address may hold.
function bare(line: string): string {
    return line.trim().replaceAll(/\/\/[^/\s]*@/gu, '//');
}

// value: a line apt prints of one file it asked for: `Hit:1 http://... noble InRelease`.
const asked = /^(?<how>Hit|Get|Err):\d+ (?<what>.+)$/u;

// invariant: why a refresh of apt's lists is no refresh, empty when it is one. apt ends well (0) on an archive it
// could not reach and keeps the old lists, so what it printed is read too: a refresh that reached no source, or that
// lost a list of a source it reached, is a failure. A source that did not answer at all beside others that did, as one
// the owner added and left, is not: its lists stand as they are.
export function unrefreshed(exit: number, said: readonly string[]): string {
    const lines = said.map((line, at) => ({
        how: asked.exec(line)?.groups?.how,
        what: asked.exec(line)?.groups?.what,
        why: `${bare(line.replace(/^Err:\d+ /u, ''))}: ${bare(said[at + 1] ?? '')}`,
    }));
    const lost = lines.filter((line) => line.how === 'Err');
    const reached = lines.some((line) => line.how === 'Hit' || line.how === 'Get');
    const counts = lost.find((line) => !reached || !(line.what?.trim() ?? '').endsWith('Release'));
    if (exit === 0) {
        return counts?.why ?? '';
    }
    if (exit === 124 || exit === 137) {
        return 'it had not ended after 30 minutes, and was stopped';
    }
    const told = said.find((line) => line.startsWith('E: '));
    return (
        counts?.why ??
        lost[0]?.why ??
        (told === undefined ? `apt-get update (exit ${String(exit)})` : bare(told.slice(3)))
    );
}

// value: how far apt says it is, from the last line of its progress (`dlstatus:25:36.5:Retrieving file 25 of 36`),
// written after a machine's name; empty while it says nothing.
export function progressOf(output: string): string {
    const percent = /^dlstatus:\d+:(?<percent>\d+)/mu.exec(output)?.groups?.percent;
    return percent === undefined ? '' : `, ${percent} % so far`;
}
