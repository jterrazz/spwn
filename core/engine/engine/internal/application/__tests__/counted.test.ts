import { background } from '../../../../../kernel/confirmation/context.ts';
import { countKept, kept } from '../counted.ts';

describe('counted', () => {
    // invariant: the count the tree reads runs the checks of a machine at most once a minute (E2E-FIX-A #25).
    test(
        'a count is read once a minute per machine, and again once its minute is past',
        cachedCounts,
    );

    test('a count that fails is read again at the next ask', failedCounts);
});

async function cachedCounts(): Promise<void> {
    const reads: string[] = [];
    let at = 0;
    const count = kept(
        async (_context, machine) => {
            reads.push(machine);
            return await Promise.resolve(reads.length);
        },
        () => new Date(at),
    );

    const said = [
        await count(background(), 'dev'),
        await count(background(), 'dev'),
        await count(background(), 'ci'),
    ];
    at = countKept - 1;
    said.push(await count(background(), 'dev'));
    at = countKept;
    said.push(await count(background(), 'dev'));

    expect([said, reads]).toStrictEqual([
        [1, 1, 2, 1, 3],
        ['dev', 'ci', 'dev'],
    ]);
}

async function failedCounts(): Promise<void> {
    let reads = 0;
    const count = kept(
        async () => {
            reads += 1;
            return reads === 1 ? await Promise.reject(new Error('gh failed')) : 4;
        },
        () => new Date(0),
    );

    const first = await count(background(), 'dev').catch(String);
    const second = await count(background(), 'dev');

    expect([first, second, reads]).toStrictEqual(['Error: gh failed', 4, 2]);
}
