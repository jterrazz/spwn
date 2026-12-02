import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import type { Tier } from '../service.ts';
import { declaredTiers } from '../specification/specification.ts';
import { tierOf } from '../tiers.ts';

const read = new Map<string, Tier>();

// invariant: the tier of a specification is read from its services' own `.tier`: the router imports it, and the
// builder leaves the tier of what it declared as the specification declares it, before the specification hands its
// cleanup to `afterAll`, which the router's process does not have. A specification whose module declares no
// specification before it throws is read from its text by `tierOf`, which rule 7 holds to what it declares.
export async function tierRead(path: string): Promise<Tier> {
    const kept = read.get(path);
    if (kept !== undefined) {
        return kept;
    }
    const before = declaredTiers().length;
    await import(resolve(path)).catch(() => undefined);
    const [tier, ...more] = declaredTiers().slice(before);
    const found =
        tier !== undefined && more.length === 0 ? tier : tierOf(path, readFileSync(path, 'utf8'));
    read.set(path, found);
    return found;
}
