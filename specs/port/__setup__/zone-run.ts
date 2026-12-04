import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';

export const plainReport = '.artifacts/port/layer.xml';
export const cellReport = '.artifacts/port/layer-cells.xml';
const router = 'packages/test/route/route.ts';

export type Run = (command: readonly string[]) => Promise<number>;
export type List = (
    command: readonly string[],
) => Promise<{ readonly code: number; readonly lines: readonly string[] }>;

// value: the folders a walk for the members of a zone never enters: what an install lays, and what git keeps.
const unwalked = new Set(['.git', 'node_modules']);

// invariant: a member of the workspace on Node is one vitest runs, never `bun test`, as `make test` leaves it to
// `pnpm -r run test`: it is the folder of a `studio.config.ts` that declares `platform: 'node'`, in any of the three quotes
// of TypeScript, found under the zone or
// as the zone itself, in the order of a walk sorted by name.
function vitestMembers(root: string, of: string): string[] {
    const found: string[] = [];
    const walk = (folder: string): void => {
        const config = join(root, folder, 'studio.config.ts');
        if (
            existsSync(config) &&
            /platform:\s*(?<quote>['"`])node\k<quote>/u.test(readFileSync(config, 'utf8'))
        ) {
            found.push(folder);
            return;
        }
        const entries = readdirSync(join(root, folder), { withFileTypes: true })
            .filter((entry) => entry.isDirectory() && !unwalked.has(entry.name))
            .map((entry) => entry.name)
            .toSorted();
        for (const name of entries) {
            walk(`${folder}/${name}`);
        }
    };
    if (existsSync(join(root, of))) {
        walk(of);
    }
    return found;
}

// invariant: a zone runs as `make test` runs it: its plain suites by the router's `bun test`, which names the suites of
// another tier and starts none of them, leaving each member vitest runs by its path (a zone that is such a member
// itself holds no plain suite, so `bun test` is not started for it), then each such member by
// `pnpm run test` in its folder, as `pnpm -r run test` runs it; then, when it holds a suite of a cell specification,
// `make real` runs those in cells on a marked guest, which refuses an unmarked host; the contract suites stay with
// `make mac-real`. The report of the cells of an earlier run is removed before anything runs, so no cell passes on the
// strength of it; a listing the router refused ends the zone with its code and starts no cell; the first red code is
// the zone's.
export async function ranZone(
    root: string,
    of: string,
    flags: readonly string[],
    doing: { readonly list: List; readonly run: Run },
): Promise<number> {
    mkdirSync(dirname(join(root, plainReport)), { recursive: true });
    rmSync(join(root, plainReport), { force: true });
    rmSync(join(root, cellReport), { force: true });
    const members = vitestMembers(root, of);
    let plain = members.includes(of)
        ? 0
        : await doing.run([
              'bun',
              router,
              'test',
              `./${of}`,
              ...flags,
              ...members.map((member) => `--path-ignore-patterns=${member}/**`),
              '--reporter=junit',
              `--reporter-outfile=${join(root, plainReport)}`,
          ]);
    for (const member of members) {
        const code = await doing.run(['pnpm', '--filter', `./${member}`, 'run', 'test']);
        plain = plain === 0 ? code : plain;
    }
    const held = await doing.list(['bun', router, 'cells', `./${of}`]);
    if (held.code !== 0) {
        process.stderr.write(
            `refused: the router ended ${String(held.code)} listing the cell suites of ${of}\n`,
        );
        return held.code;
    }
    const cells =
        held.lines.length === 0
            ? 0
            : await doing.run([
                  'make',
                  'real',
                  `PATHS=./${of}`,
                  `REPORT=${join(root, cellReport)}`,
              ]);
    return plain === 0 ? cells : plain;
}
