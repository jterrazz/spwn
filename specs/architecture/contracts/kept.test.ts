import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { FACTS } from '../../../apps/desktop/src/infrastructure/outbound/engine/store.ts';
import { declaredIn } from '../__setup__/declared/declared.ts';

const root = fileURLToPath(new URL('../../../', import.meta.url));

const isRecord = (value: unknown): value is Readonly<Record<string, unknown>> =>
    typeof value === 'object' && value !== null;

// value: the reads kept by the engine that no page of the window watches yet.
const owed = ['machinefile.show'];

// value: whether what a contract exports says how fresh its answer is.
async function isFresh(at: string): Promise<boolean> {
    const [file = '', name = ''] = at.split('#');
    const exported: unknown = await import(join(root, file));
    const one: unknown = isRecord(exported) ? exported[name] : undefined;
    return isRecord(one) && one.fresh !== undefined;
}

describe('kept', () => {
    test('the reads the window watches are those whose contract says how fresh they are', async () => {
        // Given - every call the contracts of the tree declare
        const calls = await declaredIn(root);
        const fresh = await Promise.all(
            calls.map(async ({ at, name }) => ((await isFresh(at)) ? [name] : [])),
        );

        // Then - none is asked on a timer of the window, and none is watched that the engine does not keep
        expect([...new Set(fresh.flat())].toSorted()).toStrictEqual([...FACTS, ...owed].toSorted());
    }, 20_000);
});
