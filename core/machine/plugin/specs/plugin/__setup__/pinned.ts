import { document } from '../../../../../plugin/manifest.ts';
import { withInstallers } from '../../../internal/domain/installers.ts';
import type { System } from '../../../internal/domain/method.ts';
import { entries, managerKeys } from '../../../internal/domain/method.ts';
import { resolve } from '../../../internal/domain/resolution.ts';
import { installs } from '../../../internal/domain/steps.ts';

// value: the version a file pins an app to in the run, as its manager would answer it exactly.
const asked = '1.2.3';

// value: a Mac and a Debian machine that hold every manager Spwn knows, so the run reads the app's own `install:` alone.
const machines: readonly System[] = [
    { families: [], os: 'macos', ways: managerKeys },
    { families: ['debian'], os: 'linux', ways: managerKeys },
];

// invariant: the run of an app's `install:` on machines that hold every manager: a file that pins the app to a version
// gets, on some system, a step whose words ask that very version, so a key of `install:` that changes which manager
// installs a pinned app is proved by the step it changes. Red, with every system's reason, when no system's step asks
// the version.
export function pinnedRun(text: string): string {
    const [manifest, , refused] = document.parse('manifest', text);
    if (manifest === undefined || refused.length > 0) {
        return refused.error();
    }
    const { app } = manifest;
    if (app === undefined) {
        return 'the document names no app';
    }
    const reasons: string[] = [];
    for (const system of machines) {
        try {
            const { method } = resolve(
                '@case/app',
                app,
                { named: [], system },
                {
                    deny: [],
                    prefer: [],
                    version: asked,
                },
            );
            const held = new Map(method.names.map((name) => [name, asked]));
            const words = installs('@case/app', app, method, {
                body: '',
                held,
                source: '',
            }).flatMap((step) => step.run());
            if (words.some((word) => word.endsWith(`@${asked}`))) {
                return '';
            }
            reasons.push(`${system.os}: ${method.manager} asks no version`);
        } catch (error) {
            reasons.push(`${system.os}: ${error instanceof Error ? error.message : String(error)}`);
        }
    }
    return `no step asks the version a file pins: ${reasons.join('; ')}`;
}

// invariant: a file installer must hand the fake plugin's exact bytes to the shell.
export function pluginRun(settings: (text: string) => string): (text: string) => string {
    return (text) => {
        const [read, , refused] = document.parse('manifest', text);
        if (read === undefined || refused.length > 0) {
            return refused.error();
        }
        if ((read.app?.install?.script ?? []).some((entry) => entry.from !== undefined)) {
            const body = 'install-tool\n';
            const files = new Map([['scripts/install.sh', new TextEncoder().encode(body)]]);
            const { app } = withInstallers('@case/app', read, files);
            const steps = entries(app ?? {}).flatMap((method) =>
                installs('@case/app', app ?? {}, method, { body: '', held: new Map(), source: '' }),
            );
            return steps.some((step) => {
                const [shell, flag, run] = step.run();
                return shell === '/bin/sh' && flag === '-c' && run === body;
            })
                ? ''
                : 'no step runs the installer file';
        }
        return (read.settings ?? []).some((one) => one.effect) ? settings(text) : pinnedRun(text);
    };
}
