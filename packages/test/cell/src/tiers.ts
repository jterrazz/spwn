// value: the name the package is imported by, said here alone, so the rules that hold its border read it from here.
export const packageName = '@spwn/test/cell';

// value: the one table of the tiers a test file declares by its name: the suffix, the tier, the host that runs it
// and the target that does. A test of S is any other `*.test.ts`.
export const tiers = [
    {
        host: 'any host',
        suffix: '.test.ts',
        target: 'make test',
        tier: 'S',
    },
    {
        host: 'a marked Linux guest in a run of make real, one cell per test; the marked macOS VM for a body on macos',
        suffix: '.real.test.ts',
        target: 'make real, make mac-real',
        tier: 'R',
    },
] as const;
