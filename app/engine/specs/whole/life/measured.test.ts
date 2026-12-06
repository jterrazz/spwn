import { writeFileSync } from 'node:fs';

import { endedWithin, soon, unmade } from '../__setup__/homes.ts';
import type { placed } from '../__setup__/homes.ts';
import { call } from '../__setup__/life.ts';
import { heldPast, pullHeld, pulls } from './__setup__/pulled.ts';

afterAll(async () => {
    await unmade();
});

// value: a field of a document read from the wire, none when it is no document or holds no such field.
function fieldIn(document: unknown, field: string): unknown {
    return typeof document === 'object' && document !== null
        ? Object.entries(document).find(([key]) => key === field)?.[1]
        : undefined;
}

// value: the steps of the fetch of macos the engine lists, none when it lists no such fetch.
async function fetchSteps(place: ReturnType<typeof placed>): Promise<unknown> {
    const listed: unknown = JSON.parse(await call(place, '{"call":"operations.list","input":{}}'));
    const operations = fieldIn(fieldIn(listed, 'answer'), 'operations');
    const fetch: unknown = Array.isArray(operations)
        ? operations.find((one: unknown) => fieldIn(one, 'call') === 'images.update')
        : undefined;
    return fieldIn(fetch, 'steps');
}

// value: a step of the fetch of macos, where it stands, and the percent of the 3.1 GB its pull said.
function fetchStep(state: string, value: number): unknown {
    return [
        {
            measure: { kind: 'percent', size: 3_100_000_000, value },
            name: 'fetch macos',
            state,
        },
    ];
}

// invariant: LONG-ACTIONS section 7 test 6 on the built engine: the percent its own `tart clone` prints as it pulls, on
// a pipe, reaches the fetch's operation while the pull runs, as the measure of its step, with the size the pull said;
// once the pull ends the step is done at its last percent.
describe('measured', () => {
    test('testAFetchShowsThePercentItsTartClonePrints: while a held pull of macos has said 4 % of 3.1 GB, the fetch lists its step at 4 %, then done at 100 %', async () => {
        // Given - a marked home whose engine's own `tart` says the first lines of its pull of macos, then holds
        const { engine, opening, place, release, runs } = await pullHeld();
        const fetching = call(place, '{"call":"images.update","input":{"image":"macos"}}');
        const pulled = await soon(() => pulls(runs) > 0);

        // When - the operations are listed while the pull holds, then once it was let go and the fetch answered
        let during: unknown;
        const measured = await soon(async () => {
            during = await fetchSteps(place);
            return JSON.stringify(during).includes('"value":4');
        });
        writeFileSync(release, '', { mode: 0o600 });
        const fetched = await Promise.race([fetching, heldPast(20_000)]);
        const after = await fetchSteps(place);
        await engine.stdin.end();
        const ended = await endedWithin(engine);

        // Then - the step ran at 4 % of 3.1 GB during the pull, and was done at 100 % once it ended
        expect([opening, pulled, measured, during, fetched, after, ended]).toStrictEqual([
            true,
            true,
            true,
            fetchStep('running', 4),
            '{"answer":{"current":[],"fetched":["macos"]}}',
            fetchStep('done', 100),
            0,
        ]);
    }, 60_000);

    test('the build of an image of the Library shows the percent its base pull prints, as a fetch does (LA-L8 F6)', async () => {
        // Given - a marked home whose engine's own `tart` says the first lines of its pull of a base, then holds
        const { engine, opening, place, release, runs } = await pullHeld();
        const building = call(place, '{"call":"images.update","input":{"image":"ubuntu-24.04"}}');
        const pulled = await soon(() => pulls(runs) > 0);

        // When - the operations are listed while the pull of its base holds, then it is let go
        let during: unknown;
        const measured = await soon(async () => {
            during = await fetchSteps(place);
            return JSON.stringify(during).includes('"value":4');
        });
        writeFileSync(release, '', { mode: 0o600 });
        await Promise.race([building, heldPast(20_000)]);
        await engine.stdin.end();
        const ended = await endedWithin(engine);

        // Then - the build's first step, the fetch of its base, ran at 4 % of 3.1 GB
        expect([opening, pulled, measured, during, ended]).toStrictEqual([
            true,
            true,
            true,
            [
                {
                    measure: { kind: 'percent', size: 3_100_000_000, value: 4 },
                    name: 'fetch ubuntu-24.04',
                    state: 'running',
                },
            ],
            0,
        ]);
    }, 60_000);
});
