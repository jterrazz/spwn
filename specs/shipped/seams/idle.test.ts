import { readdirSync, readFileSync } from 'node:fs';

const desktop = new URL('../../../app/desktop/', import.meta.url);

const source = (path: string): string => readFileSync(new URL(path, desktop), 'utf8');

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

    test('the notice connection has the panel read again after any read in flight', () => {
        // Given - the native link of the notices and the panel it calls
        const link = source('native/src/notices.rs');
        const panel = source('native/macos/menubar/sources/panel/Bridge.swift');

        // Then - a change reaches the refresh that owes one more read, on the main thread
        expect(link).toContain('Said::Changed => unsafe { spwn_menubar_refresh() }');
        expect(panel.split('@_cdecl("spwn_menubar_refresh")')[1]?.split('\n}')[0]).toMatch(
            /DispatchQueue\.main\.async[\s\S]*Host\.shared\?\.refresh\(owing: true\)/u,
        );
    });

    test('window readiness always starts observation and delivers the initial state', () => {
        // Given - the native host and both sides of the bridge
        const host = readFileSync(
            new URL('native/macos/menubar/sources/panel/Host.swift', desktop),
            'utf8',
        );
        const window = readFileSync(new URL('native/src/window.rs', desktop), 'utf8');
        const panel = readFileSync(
            new URL('native/macos/menubar/sources/panel/Bridge.swift', desktop),
            'utf8',
        );
        const bridge = readFileSync(new URL('native/src/menubar.rs', desktop), 'utf8');

        // Then - even when already visible the bridge reaches the initial report
        const ready = window.split('pub fn window_ready(')[1]?.split('\n}')[0];
        expect(ready).toMatch(
            /\}\s+#\[cfg\(target_os = "macos"\)\]\s+crate::menubar::observe\(&window\);/u,
        );
        expect(bridge).toContain('spwn_window_observe(pointer)');
        expect(panel).toContain('Host.shared?.observe(');
        expect(host.split('func observe(')[1]?.split('\n    }')[0]).toContain('report()');
    });

    test('a sleeping window stops its own motion, releases native watches and slows child checks', () => {
        // Given - a webview whose delivery can be suspended during a screen lock
        const shell = source('src/infrastructure/inbound/window/shell/shell.css');
        const bridge = source('native/src/menubar.rs');
        const child = source('native/src/engine_child.rs');

        // Then - even before a webview callback arrives, native work must respect the pause
        expect(shell).toMatch(/window-paused[^{}]*\{[^}]*animation-play-state: paused/u);
        expect(bridge).toContain('calls.visibility(');
        expect(child).toContain('engine.watch_interval()');
        expect(source('native/src/window.rs')).toContain('calls.current(');
    });

    test('every window module that ticks or animates by hand asks whether the window is seen', () => {
        // Given - the sources of the window, their specs left out
        const root = new URL('src/infrastructure/inbound/window/', desktop);
        const moving = readdirSync(root, { recursive: true, encoding: 'utf8' })
            .filter((name) => /\.tsx?$/u.test(name) && !name.includes('__tests__'))
            .map((name) => ({ name, text: readFileSync(new URL(name, root), 'utf8') }))
            .filter(({ text }) => /setInterval\(|requestAnimationFrame\(/u.test(text));

        // Then - the known two, each through the one rule that also hears the native window
        expect(moving.map(({ name }) => name).toSorted()).toStrictEqual([
            'parts/aged.ts',
            'parts/number.tsx',
        ]);
        expect(moving.filter(({ text }) => !/unseen\(\)[\s\S]*onSeen\(/u.test(text))).toStrictEqual(
            [],
        );
        expect(source('src/infrastructure/inbound/window/parts/unseen.ts')).toContain(
            "addEventListener('spwn-window-change'",
        );
    });
});
