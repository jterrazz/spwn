import { deepStrictEqual, ok } from 'node:assert/strict';

import { document } from '../../../../manifest.ts';
import type { Machine } from './machine.ts';

export const description = `kind: plugin
summary: A clock.
provides: [clock]
permissions: [accessibility]
service: {entry: [clock], cookies: {domains: [example.org], names: [session]}}
settings: [{name: zone, summary: Zone, effect: true}]
app:
    bundle: Clock
    updates: self
    install:
        script:
            - url: https://example.org/clock.sh
              installed-if: {script: check-clock}
`;

// invariant: observe after validation, including a read that sees a field but produces no step.
function observe(target: object, key: string, reads: string[]): void {
    const original: unknown = Reflect.get(target, key);
    ok(original !== undefined);
    Object.defineProperty(target, key, {
        get() {
            reads.push(key);
            return original;
        },
    });
}

export async function unconsumed(machine: Machine): Promise<void> {
    const parse = document.parse.bind(document);
    const reads: string[] = [];
    let guarded = 0;
    const watched: typeof document.parse = (file, raw) => {
        const parsed = parse(file, raw);
        const manifest = parsed[0];
        const app = manifest?.app;
        const sign = app?.install?.script?.[0]?.['installed-if'];
        const setting = manifest?.settings?.[0];
        if (manifest && app && sign && setting) {
            guarded += 1;
            observe(manifest, 'service', reads);
            observe(manifest, 'permissions', reads);
            observe(app, 'bundle', reads);
            observe(app, 'updates', reads);
            observe(sign, 'script', reads);
            observe(setting, 'effect', reads);
        }
        return parsed;
    };
    Object.defineProperty(document, 'parse', { configurable: true, value: watched });
    try {
        for (const system of ['linux', 'macos'] as const) {
            const before = guarded;
            const { asked, install, setting, update } = machine(description, { system });
            const { record, steps } = await install();
            deepStrictEqual(steps, [
                ['/bin/sh', '-c', 'echo the installer served at https://example.org/clock.sh\n'],
            ]);
            ok(guarded > before);
            ok(record);
            deepStrictEqual(record.names, ['https://example.org/clock.sh']);
            const installed = guarded;
            const start = asked.length;
            await update();
            ok(guarded > installed);
            const ran = asked.slice(start);
            deepStrictEqual(
                ran.filter(([program]) => program === '/usr/bin/curl').map((argv) => argv.at(-1)),
                record.names.map((name) => `url = "${name}"`),
            );
            deepStrictEqual(
                ran.filter((argv) => argv.includes('/bin/sh')).map((argv) => argv.slice(-3)),
                steps,
            );
            const { command } = await setting();
            deepStrictEqual(await command('set', '--on', 'dev', 'zone', 'utc'), [
                0,
                '{"machine":"dev","name":"zone","value":"utc","effect":"kept"}\n',
                '',
            ]);
            deepStrictEqual(reads, []);
        }
    } finally {
        Reflect.deleteProperty(document, 'parse');
    }
}
