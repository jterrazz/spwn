import { join } from 'node:path';

import { calls } from '@spwn/core/engine/engine';

import { compares, facts, judged, owedIn } from './layer.ts';
import type { Level } from './layer.ts';
import { held } from './stories.ts';

// value: the commit the branch was cut from, which the two counts that only move one way are read at.
const base = 'origin/rework/skeleton';
const declared = new Set(
    calls({ pid: 0, since: '', socket: '' }).map((handler) => handler.meta().name),
);
const untranslatedFile = 'specs/port/untranslated.txt';
const storiesFile = 'specs/port/stories.txt';

const [zone, ...flags] = process.argv.slice(2);
const root = join(import.meta.dirname, '../../..');

async function run(command: readonly string[]): Promise<number> {
    const child = Bun.spawn([...command], { cwd: root, stderr: 'inherit', stdout: 'inherit' });
    return await child.exited;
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
    const stories = await atBase(storiesFile);
    return {
        stories: {
            base: stories === undefined ? undefined : held(stories),
            now: held(await now(storiesFile)),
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
    const found = facts(root, zone, declared);
    if (typeof found === 'string') {
        process.stderr.write(`${found}\n`);
        return 2;
    }
    const tests = await run(['bun', 'test', `./${zone}`, ...flags]);
    const differential =
        compares(found).length === 0 ? undefined : await run(['make', 'port-differential']);
    const told = judged(found, { differential, tests }, await levels(zone));
    for (const line of told.lines) {
        process.stdout.write(`${line}\n`);
    }
    return told.missing.length === 0 ? 0 : 1;
}

process.exitCode = await answer();
