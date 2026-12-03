import { createHash } from 'node:crypto';
import { chmodSync, copyFileSync, existsSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';

// value: the name the guard is placed at beside the engine, the one the child of a plan resolves beside its own
// program (`core/engine/system`'s `root/guard.ts`).
const placedName = 'spwn-supervise';

// invariant: the guard `make door` left is placed beside a built engine as `spwn-supervise`, mode 0755, only when its
// bytes, read back once placed, sum to what its `.sha256` names, the sum the engine carries and holds the guard to
// before each step it runs as root; a guard missing or of other bytes is refused, and nothing stands beside the engine.
export function placed(guard: string, into: string): readonly string[] {
    const at = join(into, placedName);
    rmSync(at, { force: true });
    if (!existsSync(guard) || !existsSync(`${guard}.sha256`)) {
        return [`refused: no guard at ${guard}: run make door`];
    }
    copyFileSync(guard, at);
    chmodSync(at, 0o755);
    const sum = createHash('sha256').update(readFileSync(at)).digest('hex');
    const carried = readFileSync(`${guard}.sha256`, 'utf8').trim();
    if (sum !== carried) {
        rmSync(at, { force: true });
        return [
            `refused: ${guard} sums to ${sum}, and ${guard}.sha256, which the engine carries, names ${carried}: run make door again`,
        ];
    }
    return [];
}

if (import.meta.main) {
    const [guard, into] = process.argv.slice(2);
    if (guard === undefined || into === undefined) {
        process.stderr.write('refused: guard.ts is given <the guard make door left> <the folder of the engine>\n');
        process.exit(2);
    }
    const refused = placed(guard, into);
    for (const line of refused) {
        process.stderr.write(`${line}\n`);
    }
    process.exit(refused.length === 0 ? 0 : 1);
}
