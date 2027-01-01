import { describe, expect, test, vi } from 'vitest';

import { editFile } from '../files.ts';

// value: a process that refuses, and says why.
const gone = async () => await Promise.reject(new Error('the file is no longer there'));

describe('files', () => {
    test('the process is handed the name of the file, and no path', async () => {
        // Given - a process of the desktop
        const ask = vi.fn<(command: string, asked: Record<string, string>) => Promise<unknown>>(
            async () => {
                await Promise.resolve();
            },
        );

        // When - a file is opened in the editor
        const opened = await editFile('@yours/web-app', 'Spwn', ask);

        // Then - its name alone was said
        expect(opened).toStrictEqual({ state: 'done' });
        expect(ask.mock.calls).toStrictEqual([['files_edit', { name: '@yours/web-app' }]]);
    });

    test('a file that did not open says why, in the words of the process', async () => {
        // Given - a process that refuses, and no process at all
        const refused = await editFile('@yours/web-app', 'Spwn', gone);
        const absent = await editFile('@yours/web-app', 'Spwn');

        // Then - neither is said to have opened
        expect([refused, absent.state]).toStrictEqual([
            { state: 'refused', why: 'the file is no longer there' },
            'refused',
        ]);
    });
});
