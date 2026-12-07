import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';

// value: the commit the oracle is frozen at: the Go the port is held to is the Go this commit builds.
export const frozenAt = 'c4ea7bd6c';

// value: the template `go list` prints the files of each package of the module with: its folder, then its Go, cgo and
// embedded files, a package of another module or of the standard library printing nothing.
const each =
    '{{with .Module}}{{if eq .Path "spwn.sh"}}{{$.Dir}}|{{join $.GoFiles ","}}|{{join $.CgoFiles ","}}|{{join $.EmbedFiles ","}}{{end}}{{end}}';

// invariant: the sum of the oracle is the sha256 of every file of git its program is built from, the module's `go.mod`
// and `go.sum` included, each as its path from the module's root and its bytes, sorted by path: the same tree gives the
// same sum wherever it is built, and any change to a tracked file the build reads changes it; a guest program `make
// guests` built is no file of git and is left out. The module is `oracle`, `__legacy__/go` under the root, and a file it
// embeds from the root's data, copied there by `make oracle-shared`, is the root's file of git at the same path, its
// bytes read at the root: the move of the Go under `__legacy__/go` leaves the sum as it was.
export function sourceSum(root: string, oracle: string): string {
    const listed = Bun.spawnSync(
        ['env', 'GOWORK=off', 'go', 'list', '-deps', '-f', each, '../port/__setup__/app/cli'],
        {
            cwd: oracle,
        },
    );
    if (listed.exitCode !== 0) {
        throw new Error(`the oracle's files were not listed: ${listed.stderr.toString()}`);
    }
    const files = listed.stdout
        .toString()
        .split('\n')
        .filter((line) => line !== '')
        .flatMap((line) => {
            const [folder = '', ...lists] = line.split('|');
            return lists
                .flatMap((names) => names.split(','))
                .filter((name) => name !== '')
                .map((name) => relative(oracle, join(folder, name)));
        });
    const tracked = new Set(
        Bun.spawnSync(['git', 'ls-files', '-z'], { cwd: root }).stdout.toString().split('\0'),
    );
    const moved = relative(root, oracle);
    const fileOf = (path: string): string | undefined => {
        if (tracked.has(`${moved}/${path}`)) {
            return join(oracle, path);
        }
        return tracked.has(path) ? join(root, path) : undefined;
    };
    const hash = createHash('sha256');
    for (const path of [...new Set([...files, 'go.mod', 'go.sum'])].toSorted()) {
        const file = fileOf(path);
        if (file !== undefined) {
            hash.update(`${path}\0`);
            hash.update(readFileSync(file));
            hash.update('\0');
        }
    }
    return hash.digest('hex');
}

// value: the sha256 of a file's bytes.
export function fileSum(path: string): string {
    return createHash('sha256').update(readFileSync(path)).digest('hex');
}

// value: what `oracle.sum` keeps: the sum of the oracle's files at the frozen commit, and the sum of the fixture its
// answers were last frozen into.
export type Sums = { readonly fixture: string; readonly source: string };

export function sums(file: string): Sums {
    return sumsOf(existsSync(file) ? readFileSync(file, 'utf8') : '');
}

// invariant: the oracle is frozen, so the sum of its source, once the base branch keeps one, is never another.
export function unmoved(base: Sums, now: Sums): readonly string[] {
    return base.source === '' || base.source === now.source
        ? []
        : [
              `the oracle source sum moved from ${base.source} to ${now.source}: the oracle is frozen`,
          ];
}

export function sumsOf(text: string): Sums {
    const read = new Map(
        text
            .split('\n')
            .filter((line) => line !== '')
            .map((line) => {
                const words = line.split(' ');
                return [words[0] ?? '', words.at(-1) ?? ''] as const;
            }),
    );
    return { fixture: read.get('fixture') ?? '', source: read.get('source') ?? '' };
}

// invariant: an oracle is the Go frozen at `frozenAt` when the sum of its files is the one kept, and a frozen oracle is
// the fixture last recorded when the fixture's sum is the one kept; a sum not measured this run is not judged.
export function heldTo(
    kept: Sums,
    now: { readonly fixture?: string; readonly source?: string },
): readonly string[] {
    return [
        ...(now.source === undefined || now.source === kept.source
            ? []
            : [
                  `the oracle's files sum to ${now.source}, not to ${kept.source || 'nothing kept'}, the sum of its Go at ${frozenAt}`,
              ]),
        ...(now.fixture === undefined || now.fixture === kept.fixture
            ? []
            : [
                  `the fixture sums to ${now.fixture}, not to ${kept.fixture || 'nothing kept'}, the sum its last recording kept`,
              ]),
    ];
}

export function keepSums(file: string, kept: Sums): void {
    writeFileSync(file, `source ${frozenAt} ${kept.source}\nfixture ${kept.fixture}\n`);
}
