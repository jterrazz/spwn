import { mkdirSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';

export const plainReport = '.artifacts/port/layer.xml';
export const cellReport = '.artifacts/port/layer-cells.xml';
const router = 'packages/test/route/route.ts';

export type Run = (command: readonly string[]) => Promise<number>;
export type List = (
    command: readonly string[],
) => Promise<{ readonly code: number; readonly lines: readonly string[] }>;

// invariant: a zone runs as `make test` runs it: its plain suites by the router's `bun test`, which names the suites of
// another tier and starts none of them, then, when it holds a suite of a cell specification, `make real` runs those in
// cells on a marked guest, which refuses an unmarked host; the contract suites stay with `make mac-real`. The report of
// the cells of an earlier run is removed before anything runs, so no cell passes on the strength of it; a listing the
// router refused ends the zone with its code and starts no cell; the first red code is the zone's.
export async function ranZone(
    root: string,
    of: string,
    flags: readonly string[],
    doing: { readonly list: List; readonly run: Run },
): Promise<number> {
    mkdirSync(dirname(join(root, plainReport)), { recursive: true });
    rmSync(join(root, plainReport), { force: true });
    rmSync(join(root, cellReport), { force: true });
    const plain = await doing.run([
        'bun',
        router,
        'test',
        `./${of}`,
        ...flags,
        '--reporter=junit',
        `--reporter-outfile=${join(root, plainReport)}`,
    ]);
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
