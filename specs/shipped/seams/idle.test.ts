import { readFileSync } from 'node:fs';

const desktop = new URL('../../../app/desktop/', import.meta.url);

describe('idle', () => {
    test('the native panel has no periodic reads and reports window visibility to the webview', () => {
        // Given - the native host, the event bridge and its reader
        const host = readFileSync(
            new URL('native/macos/menubar/sources/panel/Host.swift', desktop),
            'utf8',
        );
        const bridge = readFileSync(new URL('native/src/menubar.rs', desktop), 'utf8');
        const reader = readFileSync(
            new URL('src/infrastructure/outbound/shell/visibility.ts', desktop),
            'utf8',
        );

        // Then - refresh follows events, including screen lock and occlusion
        expect(host).not.toContain('Timer.scheduledTimer');
        expect(
            [
                'didChangeOcclusionStateNotification',
                'com.apple.screenIsLocked',
                'com.apple.screenIsUnlocked',
            ].filter((event) => !host.includes(event)),
        ).toStrictEqual([]);
        expect(bridge).toContain('"spwn-window-visible"');
        expect(reader).toContain("'spwn-window-visible'");
        expect(reader).toContain("'visibilitychange'");
    });
});
