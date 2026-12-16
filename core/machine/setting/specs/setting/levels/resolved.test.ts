import { resolve } from '../../../internal/domain/level.ts';

function checkResult(): void {
    const actual = [];
    const table: ReturnType<typeof resolve>[] = [];
    for (const bits of Array.from({ length: 16 }, (_, index) => index)) {
        const [machine, device, withMachines, all] = ['machine', 'device', 'with', 'all'].map(
            (v, i) => (Math.floor(bits / 2 ** i) % 2 === 0 ? undefined : v),
        );
        for (const host of [true, false]) {
            const local = host ? device : machine;
            const expected = local ?? withMachines ?? all;
            actual.push(resolve({ machine, device, withMachines, all, host }));
            table.push({
                resolved: expected,
                from:
                    (['machine', 'device-with', 'all'] as const)[
                        [local, withMachines, all].findIndex((item) => item !== undefined)
                    ] ?? 'none',
            });
        }
    }
    expect(actual).toStrictEqual(table);
}

describe('resolved', () => {
    test('nearest wins after setting or removing any one level', checkResult);
});
