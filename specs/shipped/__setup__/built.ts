// value: the define a recipe of the Makefile bakes the build into, the commit the tree is at and that commit's day,
// read as make reads them, so a tree with no history bakes the same empty words.
function builtOf(tree: string): string {
    const read = (...words: readonly string[]): string =>
        Bun.spawnSync(['git', ...words], { cwd: tree, stderr: 'ignore' })
            .stdout.toString()
            .trim();
    return `--define 'SPWN_BUILD="${read('rev-parse', '--short=10', 'HEAD')} ${read('log', '-1', '--format=%cs')}"'`;
}

// value: the defines a recipe bakes the sums of a system's door and guard into, read by the shell as the program is built.
function summedOf(system: string): string {
    const baked = (name: string, part: string): string =>
        `--define "${name}=\\"$(cat .artifacts/door/${system}.${part}.sha256)\\""`;
    return `${baked('SPWN_DOOR', 'door')} ${baked('SPWN_GUARD', 'supervise')}`;
}

type System = 'darwin-arm64' | 'linux-arm64';

// value: the lines a recipe of the Makefile runs to build a program and check it. One for the system this runs on is
// compiled ahead by its own struck runtime, with the report of what was taken out checked too; one for another system
// keeps the whole of Bun, built by the Bun of the recipe. One that names both is the program of a guest, whose build alone
// says so.
export function linesOf(
    tree: string,
    program: string,
    entry: string,
    target?: System | { readonly host: System; readonly system: System },
): readonly [build: string, check: string] {
    const runtime = `${program.slice(0, program.lastIndexOf('/'))}/runtime`;
    const { host, system } =
        typeof target === 'object'
            ? target
            : {
                  host: process.platform === 'darwin' ? 'darwin-arm64' : 'linux-arm64',
                  system: target,
              };
    const ahead = system === undefined || system === host;
    return [
        [
            ahead ? `${runtime} build --compile --aot --trim` : 'bun build --compile',
            '--no-compile-autoload-bunfig --no-compile-autoload-dotenv --no-compile-autoload-tsconfig --no-compile-autoload-package-json --disallow-code-generation-from-strings',
            `--define 'SPWN_CHANNEL="next"' ${builtOf(tree)} ${summedOf(system ?? host)}${typeof target === 'object' ? ' --define SPWN_GUEST=true' : ''} --compile-executable-path=${runtime}`,
            ...(system === undefined ? [] : [`--target=bun-${system}`]),
            `--metafile=${program}.json --outfile=${program} ${entry}`,
            ...(ahead
                ? [
                      `--explain=trim > ${program}.trim 2>&1 || { grep -v '^aot: trim: ' ${program}.trim >&2; exit 1; }`,
                  ]
                : []),
        ].join(' '),
        `bun specs/shipped/__setup__/check.ts ${program} ${program}.json${ahead ? ` ${program}.trim` : ''}`,
    ];
}
