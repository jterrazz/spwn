// value: a name a machine of this Mac may hold, as an end of a copy writes it before its colon.
const machineName = /^[a-z0-9][a-z0-9-]{0,62}$/u;

// invariant: this is the far refusal alone, the `here` of `machines.cp`, never the parser of an end: an end is read as
// a machine's only when it is plainly `<machine>:<path>`, a machine's name, a colon, then a path that holds no NUL,
// climbs by no `..` and is no address of a URL (`//`); every other spelling counts as a path of this Mac, so a far copy
// that writes one is refused before it runs: `file:///etc/passwd`, `:/etc/passwd`, `This Mac:/etc/passwd`, a path with
// a slash before its first colon. What a copy asked here then makes of `Dev:.` or `build:../x` is the parser's, which
// answers `machine.bad-name` or `machine.bad-path` as the oracle's does (`copy.go:97`, T2-MACHINE-2).
export function ofThisMac(end: string): boolean {
    const colon = end.indexOf(':');
    if (colon === -1) {
        return true;
    }
    const path = end.slice(colon + 1);
    return (
        !machineName.test(end.slice(0, colon)) ||
        path === '' ||
        path.startsWith('//') ||
        path.includes('\0') ||
        path.split('/').includes('..')
    );
}
