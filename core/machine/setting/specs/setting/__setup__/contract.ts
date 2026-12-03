import type { Shelf, Values } from '../../../internal/application/gateway/contract.ts';
import type { Declared } from '../../../internal/domain/setting.ts';

// value: what one adapter of the gateways is opened as: a shelf that declares exactly the settings given, and values
// that hold nothing.
export type Open = (
    ...declared: readonly Declared[]
) => Promise<readonly [Shelf, Values]>;

const zone: Declared = { name: 'timezone', values: ['utc', 'europe/paris'] };

// invariant: every adapter passes this suite, the fake included: each case answers what it found, in the order of the
// cases, and the suite asks it all.
export async function contract(open: Open): Promise<readonly unknown[]> {
    const [shelf] = await open(zone);
    const found = await shelf.setting('timezone');
    const missing = await shelf.setting('hostname');
    const [, values] = await open();
    await values.set('dev', 'timezone', 'utc');
    await values.set('dev', 'timezone', 'europe/paris');
    const own = await values.get('dev', 'timezone');
    const other = await values.get('lab', 'timezone');
    const [, emptied] = await open();
    await emptied.set('dev', 'timezone', 'utc');
    await emptied.unset('dev', 'timezone');
    const gone = await emptied.get('dev', 'timezone');
    return [found, missing[1], own, other[1], gone[1]];
}

// value: what every adapter answers the suite.
export const answered: readonly unknown[] = [
    [zone, true],
    false,
    ['europe/paris', true],
    false,
    false,
];
