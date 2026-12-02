import { readFileSync } from 'node:fs';

// invariant: this runs when a program is bundled or a file of it transpiled, never when the program runs: `door.ts`
// and `guarded.ts` import it as a macro, so the sum `make door` wrote beside the door, or beside the guard of the
// steps run as root, of a system is carried in the program as text. A sum that is not there is carried as nothing,
// which no bytes match.
export function fixed(system: string, built: 'door' | 'supervise' = 'door'): string {
    const beside = new URL(
        `../../../../../../.artifacts/door/${system}.${built}.sha256`,
        import.meta.url,
    );
    try {
        return readFileSync(beside, 'utf8').trim();
    } catch {
        return '';
    }
}
