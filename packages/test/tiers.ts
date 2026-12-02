import type { Tier } from './service.ts';

// value: the one table of the tiers: what a specification declares, the host that holds it, and the target that runs
// it there. `make test` runs the emulated tier and routes the others to their target.
export const tiers = [
    {
        declares: 'only <system>.compose()',
        host: 'any host',
        target: 'make test',
        tier: 'emulated',
    },
    {
        declares: 'a cell()',
        host: 'a marked Linux guest, one cell entered per test name',
        target: 'make real',
        tier: 'cell',
    },
    {
        declares: 'a contract()',
        host: 'the marked macOS VM, under the contract convention',
        target: 'make mac-real',
        tier: 'contract',
    },
] as const satisfies readonly {
    readonly declares: string;
    readonly host: string;
    readonly target: string;
    readonly tier: Tier;
}[];

// value: the services a specification may import of the cell part, which alone change its tier: by the part's name,
// or, in the package's own specifications, by the path of the file that defines them.
const cellFace =
    /import\s*\{(?<names>[^}]*)\}\s*from\s*'(?:@spwn\/test\/cell|(?:\.{1,2}\/)+cell\/src\/service\.ts)'/u;

// invariant: the tier of a specification is read from the services it declares: a cell() makes it of the cell tier, a
// contract() of the contract tier, and only <system>.compose() of the emulated one; a specification that declares both
// a cell and a contract is refused, since no host holds both. Rule 7 holds every service to the `services` record, so
// what is imported and called is what is declared.
export function tierOf(file: string, text: string): Tier {
    const imported = new Set(
        (cellFace.exec(text)?.groups?.names ?? '')
            .split(',')
            .map((name) => name.trim())
            .filter(Boolean),
    );
    const called = (name: string): boolean =>
        imported.has(name) && new RegExp(`\\b${name}\\(`, 'u').test(text);
    if (called('cell') && called('contract')) {
        throw new Error(
            `refused: ${file} declares a cell() and a contract(): no host holds both, so declare each in a specification of its own`,
        );
    }
    if (called('cell')) {
        return 'cell';
    }
    return called('contract') ? 'contract' : 'emulated';
}

const specificationImport = /^import\s[^;]*?from\s*'(?<path>\.{1,2}\/[^']*\.specification\.ts)'/gmu;

// value: the specifications a test file imports, by the paths it names them with, read from its import lines alone.
export function specificationsOf(text: string): readonly string[] {
    return [...text.matchAll(specificationImport)].map((found) => found.groups?.path ?? '');
}
