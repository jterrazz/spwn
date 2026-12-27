import { part0_000 } from './stored-part0-000.generated.ts';
import { part1_000 } from './stored-part1-000.generated.ts';
import { part2_000 } from './stored-part2-000.generated.ts';
import { part3_000 } from './stored-part3-000.generated.ts';
import { part4_000 } from './stored-part4-000.generated.ts';
import { part5_000 } from './stored-part5-000.generated.ts';

// value: the store the engine carries, each file by its path in base64, written by `make generate` from store/.
export const embedded: Readonly<Record<string, string>> = {
    ...part0_000,
    ...part1_000,
    ...part2_000,
    ...part3_000,
    ...part4_000,
    ...part5_000,
};
