import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { document } from '../../../manifest.ts';
import { declarations } from './__setup__/cases.ts';
import { description } from './__setup__/unconsumed.ts';

describe('declared', () => {
    test('testEveryDeclarationIsPresentOnTheGuardedPlugin', () => {
        // Given - the plugin whose reads are observed after validation
        const [manifest] = document.parse('clock', description);
        const path = join(import.meta.dir, '../no-consumer.yaml');
        const declared = declarations(readFileSync(path, 'utf8'));
        // Then - every declaration is present and has its own reason
        expect(manifest).toMatchObject({
            permissions: ['accessibility'],
            settings: [{ effect: true }],
        });
        expect(manifest?.service).toStrictEqual({
            entry: ['clock'],
            cookies: { domains: ['example.org'], names: ['session'] },
        });
        expect([
            manifest?.app?.bundle,
            manifest?.app?.updates,
            manifest?.app?.install?.script?.[0]?.['installed-if'].script,
        ]).toStrictEqual(['Clock', 'self', 'check-clock']);
        expect([...declared.values()].every((value) => value.trim() !== '')).toBe(true);
        expect([...declared.keys()].toSorted()).toStrictEqual([
            'app.bundle effect',
            'app.install.script.installed-if.script effect',
            'app.updates effect',
            'permissions effect',
            'service effect',
            'service.cookies effect',
            'service.cookies.domains effect',
            'service.cookies.names effect',
            'service.entry effect',
            'settings.effect effect',
        ]);
    });
});
