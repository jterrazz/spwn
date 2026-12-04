import { describe, expect, test } from 'vitest';

import { framed } from '../framed.ts';
import { asking, detail, read, unknown } from './framed.fixtures.ts';

describe('closed', () => {
    test('the engine path says why each Ask of the Guide is closed, and leaves the name it cannot save in no tone', () => {
        // Given - the engine path's steps that ask macOS, its name step, and Ready, behind which the name lies
        const engine = framed(asking().engine, undefined, unknown);
        const asks = ['notifications', 'local-network'].map((step) =>
            detail(read(engine, `around/guide/${step}`)),
        );
        const name = read(engine, 'around/guide/name');
        const ready = read(engine, 'around/guide/ready');
        const walk = ready.state === 'read' ? ready.document.blocks[0] : undefined;
        const named =
            walk?.kind === 'steps'
                ? walk.steps.find((step) => step.label === "This Mac's name")
                : undefined;

        // Then - each Ask's step says what it waits for, the name promises no Settings, and it is behind in no tone
        expect(asks).toStrictEqual([
            'A macOS permission. Its prompt shows once you press Ask. Asking waits until this window reads the permissions.',
            'A macOS privacy permission. Without it a machine is created and never answers. Asking waits until this window reads the permissions.',
        ]);
        expect(detail(name)).toBe('');
        expect(named).toBeDefined();
        expect(named?.tone).toBeUndefined();
    });

    test('the engine path’s Permissions says the command that reads them with no Markdown drawn raw', () => {
        // Given - Settings on the engine path, as its permissions are not read
        const engine = framed(asking().engine, undefined, unknown);
        const text = JSON.stringify(read(engine, 'around/settings'));

        // Then - it names the command, and holds no backtick
        expect(text).toContain('The command spwn permissions list reads them.');
        expect(text).not.toContain('`');
    });
});
