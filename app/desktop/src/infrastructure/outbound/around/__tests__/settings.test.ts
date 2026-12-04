import { describe, expect, test } from 'vitest';

import { framed } from '../framed.ts';
import { asking, read, unknown } from './framed.fixtures.ts';

describe('settings', () => {
    test('the engine path’s Permissions says the command that reads them with no Markdown drawn raw', () => {
        // Given - Settings on the engine path, as its permissions are not read
        const engine = framed(asking().engine, undefined, unknown);
        const text = JSON.stringify(read(engine, 'around/settings'));

        // Then - it names the command, and holds no backtick
        expect(text).toContain('The command spwn permissions list reads them.');
        expect(text).not.toContain('`');
    });
});
