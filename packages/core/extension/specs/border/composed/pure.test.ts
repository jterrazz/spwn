import { example } from '@spwn/extensions/example';
import { mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

import { manifest } from '../../../../engine/specs/extensiontest/__setup__/suite.ts';

const api = resolve(import.meta.dir, '../../..');
const face = join(api, 'index.ts');
const display = join(api, 'display.ts');
const specimen = join(api, '../../extensions/machines/example/extension.ts');

const folders: string[] = [];

describe('pure', () => {
    afterEach(() => {
        for (const folder of folders.splice(0)) {
            rmSync(folder, { force: true, recursive: true });
        }
    });

    test('(f) composing twice gives equal values', () => {
        // Given - the specimen composed twice
        const first = example();
        const second = example();

        // Then - the two say the same manifest, the same names and the same declarations, call for call
        expect(manifest(second)).toBe(manifest(first));
        expect(Object.keys(second)).toStrictEqual(Object.keys(first));
        expect(second.calls?.map((call) => call.command)).toStrictEqual(
            first.calls?.map((call) => call.command),
        );
    });

    test('(f) importing the faces and an extension runs nothing: no output, and no file where it runs', () => {
        // Given - an empty working folder, and a home of its own for the runtime's caches, for a process of the runtime
        const here = mkdtempSync(join(tmpdir(), 'border-import-'));
        const home = mkdtempSync(join(tmpdir(), 'border-home-'));
        folders.push(here, home);
        const imports = [face, display, specimen]
            .map((path) => `await import(${JSON.stringify(path)});`)
            .join(' ');

        // When - the process imports the two faces and the specimen, and does nothing else
        const ran = Bun.spawnSync({
            cmd: [process.execPath, '-e', imports],
            cwd: here,
            env: { HOME: home },
        });

        // Then - it said nothing, exited 0, and left its working folder empty
        expect([ran.exitCode, ran.stdout.toString(), ran.stderr.toString()]).toStrictEqual([
            0,
            '',
            '',
        ]);
        expect(readdirSync(here)).toStrictEqual([]);
    });
});
