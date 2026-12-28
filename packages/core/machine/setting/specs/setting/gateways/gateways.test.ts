import { Store } from '../../../__tests__/setting/shelf.adapter.ts';
import type { Declared } from '../../../internal/domain/setting.ts';

const zone: Declared = { name: 'timezone', values: ['utc', 'europe/paris'] };

describe('gateways', () => {
    test('testTheFakeIsAShelfAndItsValues: the store held in memory passes the suite every adapter of the gateways passes', async () => {
        // Given - a store that declares one setting, and two that declare none
        const shelf = new Store(zone);
        const values = new Store();
        const emptied = new Store();

        // When - a declared setting and one nothing declares are read, a value set twice, and one set then taken back
        const found = await shelf.setting('timezone');
        const { 1: unfound } = await shelf.setting('hostname');
        await values.set('dev', 'timezone', 'utc');
        await values.set('dev', 'timezone', 'europe/paris');
        const own = await values.get('dev', 'timezone');
        const { 1: other } = await values.get('lab', 'timezone');
        await emptied.set('dev', 'timezone', 'utc');
        await emptied.unset('dev', 'timezone');
        const { 1: gone } = await emptied.get('dev', 'timezone');
        const received: unknown[] = [found, unfound, own, other, gone];

        // Then - the setting is found with its values, a value is read back for its machine alone, and one taken back is gone
        expect(received).toStrictEqual([[zone, true], false, ['europe/paris', true], false, false]);
    });
});
