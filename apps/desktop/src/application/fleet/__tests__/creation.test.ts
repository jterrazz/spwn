import { describe, expect, test } from 'vitest';

import { prepareCreation } from '../creation.ts';
import type { Job } from '../gateway.ts';

const file = '@spwn/developer';
const shown: Job = {
    file,
    snapshot: 'first',
    tools: [],
    defaults: {},
    packs: [],
    foreseen: {
        coverable: true,
        digest: 'first',
        gives: { protection: false, scopes: [] },
        notices: [],
        plugins: [],
        steps: [],
        unknown: [],
    },
};
const call = {
    name: 'machines.create',
    inputs: { from: file, name: 'Lab', count: '1', names: ['Lab'] },
};
const request = { file, shown, count: 1, call };

describe('creation', () => {
    test('a fresh preview binds the work once without changing the original call', async () => {
        // Given - the engine still offers the preview on screen
        const read = async () => await Promise.resolve(shown);

        // When - the owner approves one creation
        const result = await prepareCreation({ read, press: () => 'once' }, request);

        // Then - only the approved call carries the preview
        expect(result).toStrictEqual({
            kind: 'ready',
            creation: {
                call: { ...call, inputs: { ...call.inputs, presses: ['once'], preview: 'first' } },
                job: shown,
                presses: ['once'],
            },
        });
        expect(call.inputs).not.toHaveProperty('presses');
    });

    test('a different file needs its own review even if the steps match', async () => {
        // Given - the shelf changed while the owner was reading the first file
        const current = { ...shown, file: '@spwn/support' };
        const read = async () => await Promise.resolve(current);

        // When - the engine answers with a job for another file
        const result = await prepareCreation({ read, press: () => 'unused' }, request);

        // Then - neither file is accepted on behalf of the other
        expect(result).toStrictEqual({ kind: 'review', job: undefined });
    });

    test('a file that cannot be read again carries no authority to create', async () => {
        // Given - a reader that fails before it can return a promise
        const offline = new Error('offline');
        const read = (): never => {
            throw offline;
        };

        // Then - the owner has to review the request again
        await expect(
            prepareCreation({ read, press: () => 'unused' }, request),
        ).resolves.toStrictEqual({
            kind: 'review',
            job: undefined,
        });
    });

    test('creation alone neither reads the file nor binds any setup to the call', async () => {
        // Given - a request to create without applying a job
        const result = await prepareCreation(
            { read: undefined, press: () => 'unused' },
            { ...request, shown: undefined },
        );

        // Then - the original call is ready with no setup attached
        expect(result).toStrictEqual({
            kind: 'ready',
            creation: { call, job: undefined, presses: [] },
        });
    });
});
