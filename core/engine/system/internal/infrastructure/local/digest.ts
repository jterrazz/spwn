import { readFileSync } from 'node:fs';

// invariant: this runs when a program is bundled or a file of it transpiled, never when the program runs: `door.ts`
// imports it as a macro, so the sum `make door` wrote beside the door of a system is carried in the program as text.
// A sum that is not there is carried as nothing, which no door's bytes match.
export function fixed(system: string): string {
    const beside = new URL(
        `../../../../../../.artifacts/door/${system}.door.sha256`,
        import.meta.url,
    );
    try {
        return readFileSync(beside, 'utf8').trim();
    } catch {
        return '';
    }
}
