import { readFileSync } from 'node:fs';

// invariant: this runs when a program is bundled or a file of it transpiled, never when the program runs: `sums.ts`
// imports it as a macro, so the sum `make door` wrote beside the door, or beside the guard of the steps run as root,
// of a system is carried in the program as text. A sum that is not there is carried as nothing, which no bytes match.
// A program that ships is compiled ahead, where no macro runs: its recipe bakes the same sums as the defines
// `SPWN_DOOR` and `SPWN_GUARD`, and the compiler refuses a build that has neither.
export function fixed(system: string, built: 'door' | 'supervise' = 'door'): string {
    const beside = new URL(
        `../../../../../../../.artifacts/door/${system}.${built}.sha256`,
        import.meta.url,
    );
    try {
        return readFileSync(beside, 'utf8').trim();
    } catch {
        return '';
    }
}
