// value: the words of a name by which an address asks a build: `platform`, `os_version`, `target-arch`.
const asking = new Set([
    'arch',
    'architecture',
    'channel',
    'distro',
    'libc',
    'os',
    'platform',
    'target',
    'version',
]);

// invariant: what is no secret of an address, decided here alone, by its name and never by its look: a value under a name
// that asks a build. A word, a date or a number under any other name may be a password, and is hidden.
export function asksBuild(name: string): boolean {
    return name
        .toLowerCase()
        .split(/[-_]/u)
        .every((word) => asking.has(word));
}
