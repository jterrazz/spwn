import { readdirSync, readFileSync } from 'node:fs';

describe('capabilities', () => {
    test('only the main window can listen for events, drag and toggle its size', () => {
        // Given - the capabilities Tauri packages with the desktop app
        const folder = new URL('../../../apps/desktop/native/capabilities/', import.meta.url);

        // When - inventory the grants and read the default one without its description
        const files = readdirSync(folder, { encoding: 'utf8', recursive: true }).filter((file) =>
            /\.(?:json5?|toml)$/u.test(file),
        );
        const capability: unknown = JSON.parse(
            readFileSync(new URL('default.json', folder), 'utf8'),
        );
        if (typeof capability !== 'object' || capability === null) {
            throw new Error('Invalid default capability');
        }
        const grants = Object.fromEntries(
            Object.entries(capability).filter(([field]) => field !== 'description'),
        );

        // Then - only the main window gets the four operations its controls need
        expect(files).toStrictEqual(['default.json']);
        expect(grants).toStrictEqual({
            identifier: 'default',
            windows: ['main'],
            permissions: [
                'core:event:allow-listen',
                'core:event:allow-unlisten',
                'core:window:allow-internal-toggle-maximize',
                'core:window:allow-start-dragging',
            ],
        });
    });
});
