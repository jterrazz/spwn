import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import type { Files } from '../../../../../engine/system/contract/files.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { held } from '../../../../../kernel/failure/failure.ts';
import { allowed, behindTheMarker, marker, markerSaid } from '../../../composition.ts';
import type { Home } from '../../../composition.ts';
import { unmarked } from '../../../contract/modes.ts';
import { cleaned, fresh } from '../__setup__/copying.ts';

const context = background();

function holding(files: Files, path: string): () => Promise<Home> {
    return async () => await Promise.resolve({ account: path, files, path });
}

// value: the refusal an allowance threw, by its code and subject; none when it threw none.
async function refusal(act: () => Promise<unknown>): Promise<string> {
    try {
        await act();
    } catch (error) {
        const known = held(error);
        return known === undefined
            ? `not a failure: ${String(error)}`
            : `${known.mode.code}: ${known.subject}`;
    }
    return 'none';
}

afterAll(cleaned);

describe('marker', () => {
    test('testTheEnginesOwnMachinesComposeOnlyBehindTheMarker', async () => {
        // Given - a home with no marker, one whose marker is a folder, a marked home, and a home that cannot be opened
        const [bare, barePath] = await fresh();
        const [folder, folderPath] = await fresh();
        mkdirSync(join(folderPath, marker), { recursive: true });
        const [marked, markedPath] = await fresh();
        mkdirSync(join(markedPath, '.config/spwn-next'), { recursive: true });
        writeFileSync(join(markedPath, marker), '', { mode: 0o600 });

        // When - the engine's own machines are asked to compose in each
        const said = [
            await refusal(async () => {
                await allowed(context, holding(bare, barePath));
            }),
            await refusal(async () => {
                await allowed(context, holding(folder, folderPath));
            }),
            await refusal(async () => {
                await allowed(context, holding(marked, markedPath));
            }),
            await refusal(async () => {
                await allowed(context, async () => await Promise.reject(new Error('no home')));
            }),
            await refusal(async () => {
                await allowed(context, undefined);
            }),
        ];

        // Then - the marker alone decides, and each refusal names it
        expect([marker, said]).toStrictEqual([
            '.config/spwn-next/own-machines',
            [
                `machine.unmarked: ${markerSaid}`,
                `machine.unmarked: ${markerSaid}`,
                'none',
                `machine.unmarked: ${markerSaid}`,
                `machine.unmarked: ${markerSaid}`,
            ],
        ]);
    });

    test('testTheEnginesOwnHypervisorIsRefusedWithoutTheMarker', async () => {
        // Given - the opening of the engine's own hypervisor, which counts each time it is asked
        let opened = 0;
        const open = async (): Promise<string> => {
            opened += 1;
            return await Promise.resolve('the hypervisor');
        };
        const [bare, barePath] = await fresh();
        const [marked, markedPath] = await fresh();
        mkdirSync(join(markedPath, '.config/spwn-next'), { recursive: true });
        writeFileSync(join(markedPath, marker), '', { mode: 0o600 });

        // When - it is opened behind the marker in a home that holds none, then in one that does
        const refused = await refusal(
            async () => await behindTheMarker(holding(bare, barePath), open)(context),
        );
        const without = opened;
        const composed = await behindTheMarker(holding(marked, markedPath), open)(context);

        // Then - the first is refused naming the marker and its repair, and opened nothing; the second opened once
        expect([refused, without, unmarked.when, unmarked.repair, composed, opened]).toStrictEqual([
            `${unmarked.code}: ${markerSaid}`,
            0,
            'this account has not allowed Spwn to run machines of its own on this Mac, so none is listed or made here: an account allows it once, and Spwn keeps that as the file',
            'allow it in the account that should run them: choose Set up under Machines in the window, or run `spwn setup own`, which asks you once; only one account of a Mac should',
            'the hypervisor',
            1,
        ]);
    });
});
