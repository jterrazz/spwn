import { calls } from '@spwn/core/engine/engine';
import { mkdirSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';

import { compares, facts, judged, owedIn, passed } from './layer.ts';
import type { Level } from './layer.ts';
import { floors } from './owing.ts';

// value: the commit the branch was cut from, which the two counts that only move one way are read at.
const base = 'origin/rework/skeleton';
const declared = new Set(
    calls({ pid: 0, since: '', socket: '' }).map((handler) => handler.meta().name),
);
const untranslatedFile = 'specs/port/untranslated.txt';
const floorsFile = 'specs/port/floors.txt';

const [zone, ...flags] = process.argv.slice(2);
const root = join(import.meta.dirname, '../../..');

async function run(command: readonly string[]): Promise<number> {
    const child = Bun.spawn([...command], { cwd: root, stderr: 'inherit', stdout: 'inherit' });
    return await child.exited;
}

async function baseHeld(): Promise<boolean> {
    const child = Bun.spawn(['git', 'rev-parse', '--verify', '--quiet', `${base}^{commit}`], {
        cwd: root,
        stderr: 'ignore',
        stdout: 'ignore',
    });
    return (await child.exited) === 0;
}

async function atBase(path: string): Promise<string | undefined> {
    const child = Bun.spawn(['git', 'show', `${base}:${path}`], {
        cwd: root,
        stderr: 'ignore',
        stdout: 'pipe',
    });
    const text = await new Response(child.stdout).text();
    return (await child.exited) === 0 ? text : undefined;
}

async function now(path: string): Promise<string> {
    const file = Bun.file(join(root, path));
    return (await file.exists()) ? await file.text() : '';
}

async function levels(of: string): Promise<{ stories: Level; untranslated: Level }> {
    const before = await atBase(untranslatedFile);
    const kept = await atBase(floorsFile);
    const atBaseFloors = kept === undefined ? undefined : floors(kept);
    const nowFloors = floors(await now(floorsFile));
    return {
        stories: {
            base: typeof atBaseFloors === 'object' ? atBaseFloors.stories : undefined,
            now: typeof nowFloors === 'object' ? nowFloors.stories : 0,
        },
        untranslated: {
            base: before === undefined ? undefined : owedIn(before, of).lines.length,
            now: owedIn(await now(untranslatedFile), of).lines.length,
        },
    };
}

async function answer(): Promise<number> {
    if (zone === undefined || zone === '') {
        process.stderr.write(
            'refused: LAYER is the zone to judge, as `make port-layer LAYER=core/kernel`\n',
        );
        return 2;
    }
    if (!(await baseHeld())) {
        process.stderr.write(
            `refused: ${base} is not in this clone, and the ceilings are read against it: fetch it first\n`,
        );
        return 2;
    }
    const refusal = facts(root, zone, declared, []);
    if (typeof refusal === 'string') {
        process.stderr.write(`${refusal}\n`);
        return 2;
    }
    const report = join(root, '.artifacts/port/layer.xml');
    mkdirSync(dirname(report), { recursive: true });
    rmSync(report, { force: true });
    const tests = await run([
        'bun',
        'test',
        `./${zone}`,
        ...flags,
        '--reporter=junit',
        `--reporter-outfile=${report}`,
    ]);
    const found = facts(root, zone, declared, passed(await now('.artifacts/port/layer.xml'), root));
    if (typeof found === 'string') {
        process.stderr.write(`${found}\n`);
        return 2;
    }
    const differential =
        compares(found).length === 0 ? undefined : await run(['make', 'port-differential']);
    const told = judged(found, { differential, tests }, await levels(zone));
    for (const line of told.lines) {
        process.stdout.write(`${line}\n`);
    }
    return told.missing.length === 0 ? 0 : 1;
}

process.exitCode = await answer();
