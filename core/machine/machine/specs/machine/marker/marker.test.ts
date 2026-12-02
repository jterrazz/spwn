import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { createSystem, realKernel } from '../../../../../engine/system/composition.ts';
import type { Files } from '../../../../../engine/system/contract/files.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { held } from '../../../../../kernel/failure/failure.ts';
import { allowed, marker, markerSaid } from '../../../composition.ts';
import type { Home } from '../../../composition.ts';

const context = background();

const scratch = mkdtempSync(join(realpathSync(tmpdir()), 'machine-marker-'));

afterAll(() => {
    rmSync(scratch, { force: true, recursive: true });
});

// value: the door to the files of a fresh home of the proofs, and its path.
async function homeOf(name: string): Promise<[Files, string]> {
    const at = join(scratch, name);
    mkdirSync(at);
    const kernel = realKernel((code) => {
        throw new Error('the process was asked to end', { cause: code });
    });
    const told = await createSystem(kernel).opened(join(scratch, `state-${name}`), scratch);
    if ('refused' in told) {
        throw new Error(told.refused);
    }
    return [await told.local.files(at), at];
}

function holding(files: Files, path: string): () => Promise<Home> {
    return async () => await Promise.resolve({ account: path, files, path });
}

// value: the refusal an allowance threw, by its code and subject; none when it threw none.
async function refusal(act: () => Promise<void>): Promise<string> {
    try {
        await act();
    } catch (error) {
        const known = held(error);
        return known === undefined ? `not a failure: ${String(error)}` : `${known.mode.code}: ${known.subject}`;
    }
    return 'none';
}

describe('marker', () => {
    test('testTheEnginesOwnMachinesComposeOnlyBehindTheMarker', async () => {
        // Given - a home with no marker, one whose marker is a folder, a marked home, and a home that cannot be opened
        const [bare, barePath] = await homeOf('bare');
        const [folder, folderPath] = await homeOf('folder');
        mkdirSync(join(folderPath, marker), { recursive: true });
        const [marked, markedPath] = await homeOf('marked');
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
});
