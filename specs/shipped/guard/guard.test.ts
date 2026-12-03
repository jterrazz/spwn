import { createHash } from 'node:crypto';
import {
    chmodSync,
    mkdirSync,
    mkdtempSync,
    readFileSync,
    rmSync,
    statSync,
    writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const tree = fileURLToPath(new URL('../../../', import.meta.url));
const script = fileURLToPath(new URL('../__setup__/guard.ts', import.meta.url));

// value: what placing a guard beside an engine said on its stream of errors, then its exit when it was not 0.
function placed(guard: string, into: string): readonly string[] {
    const run = Bun.spawnSync([process.execPath, script, guard, into]);
    const said = run.stderr
        .toString()
        .split('\n')
        .filter((line) => line !== '');
    return run.exitCode === 0 ? said : [...said, `exit ${String(run.exitCode)}`];
}
const scratch = mkdtempSync(join(tmpdir(), 'guard-'));

afterAll(() => {
    rmSync(scratch, { force: true, recursive: true });
});

const sumOf = (bytes: string): string => createHash('sha256').update(bytes).digest('hex');

// value: a guard as `make door` leaves it, its bytes and its sum beside it, in a folder of the proof's own, and the
// folder of a built engine it is placed beside.
function built(bytes: string, sum: string): { readonly guard: string; readonly into: string } {
    const folder = mkdtempSync(join(scratch, 'door-'));
    const guard = join(folder, 'darwin-arm64.supervise');
    writeFileSync(guard, bytes);
    chmodSync(guard, 0o755);
    writeFileSync(`${guard}.sha256`, `${sum}\n`);
    const into = join(folder, 'bun');
    mkdirSync(into);
    return { guard, into };
}

// value: the lines of a target's recipe, printed and not run, that place a guard or build an engine.
function recipe(target: string): readonly string[] {
    return Bun.spawnSync(['make', '--no-print-directory', '-n', target], { cwd: tree })
        .stdout.toString()
        .split('\n')
        .filter((line) => /^bun (?:build|specs\/shipped\/__setup__\/guard\.ts) /u.test(line))
        .map((line) =>
            line.replace(/^bun build .*--outfile=(?<program>\S+) .*$/u, 'built $<program>'),
        );
}

describe('guard', () => {
    test('a guard is placed beside the engine as spwn-supervise, its bytes the ones its sum names, closed to writes but its owner', () => {
        // Given - a guard and its sum, as make door leaves them
        const { guard, into } = built('guard', sumOf('guard'));

        // When - it is placed beside a built engine
        const refused = placed(guard, into);

        // Then - it stands at spwn-supervise with its bytes, mode 0755
        const at = join(into, 'spwn-supervise');
        expect([
            refused,
            readFileSync(at, 'utf8'),
            statSync(at).mode.toString(8).slice(-4),
        ]).toStrictEqual([[], 'guard', '0755']);
    });

    test('a guard whose bytes are not the ones its sum names is refused, and none stands beside the engine', () => {
        // Given - a guard whose sum was written for other bytes
        const { guard, into } = built('guard', sumOf('another'));

        // When - it is placed
        const refused = placed(guard, into);

        // Then - it is refused, naming both sums, and nothing stands at spwn-supervise
        expect([
            refused,
            statSync(join(into, 'spwn-supervise'), { throwIfNoEntry: false }),
        ]).toStrictEqual([
            [
                `refused: ${guard} sums to ${sumOf('guard')}, and ${guard}.sha256, which the engine carries, names ${sumOf('another')}: run make door again`,
                'exit 1',
            ],
            undefined,
        ]);
    });

    test('a guard make door did not leave is refused', () => {
        // Given - a folder with no guard
        const { into } = built('guard', sumOf('guard'));
        const missing = join(scratch, 'none.supervise');

        // When - it is placed
        const refused = placed(missing, into);

        // Then - it is refused, naming the target that builds it
        expect(refused).toStrictEqual([`refused: no guard at ${missing}: run make door`, 'exit 1']);
    });

    test('make darwin and port-differential place the guard of their system beside the engine they build, once it is built', () => {
        // Given - the recipes, printed and not run
        const darwin = recipe('darwin');
        const port = recipe('port-differential');

        // Then - each engine is followed by its guard, the Mac's for make darwin, the host's for the port's
        const host = process.platform === 'darwin' ? 'darwin-arm64' : 'linux-arm64';
        expect([darwin, port]).toStrictEqual([
            [
                'built .artifacts/bun/darwin-arm64/engine',
                'built .artifacts/bun/darwin-arm64/spwn',
                'bun specs/shipped/__setup__/guard.ts .artifacts/door/darwin-arm64.supervise .artifacts/bun/darwin-arm64',
            ],
            [
                'built .artifacts/port/engine',
                `bun specs/shipped/__setup__/guard.ts .artifacts/door/${host}.supervise .artifacts/port`,
            ],
        ]);
    });
});
