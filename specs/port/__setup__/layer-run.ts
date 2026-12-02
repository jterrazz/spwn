import { calls } from '@spwn/core/engine/engine';
import { mkdirSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';

import { compares, facts, judged, owedIn, withMac } from './layer.ts';
import type { Level } from './layer.ts';
import { passed, passedElsewhere } from './report.ts';
import { listed } from './stories.ts';

// value: the commit the branch was cut from, which the two counts that only move one way are read at.
const base = 'origin/rework/skeleton';
const declared = new Set(
    calls({ pid: 0, since: '', socket: '' }).map((handler) => handler.meta().name),
);
const untranslatedFile = 'specs/port/untranslated.txt';
const passingFile = 'specs/port/stories-passing.txt';

const [zone, ...given] = process.argv.slice(2);
const macOption = '--macos=';
const macReport = given.find((one) => one.startsWith(macOption))?.slice(macOption.length);
const flags = given.filter((one) => !one.startsWith(macOption));
const root = join(import.meta.dirname, '../../..');

async function run(command: readonly string[]): Promise<number> {
    const child = Bun.spawn([...command], { cwd: root, stderr: 'inherit', stdout: 'inherit' });
    return await child.exited;
}

async function linesOf(command: readonly string[]): Promise<readonly string[]> {
    const child = Bun.spawn([...command], { cwd: root, stderr: 'inherit', stdout: 'pipe' });
    const text = await new Response(child.stdout).text();
    await child.exited;
    return text.split('\n').filter((line) => line !== '');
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

// value: the lines of a zone still owed, which only fall; a line dropped by a decision is no debt (plan amendment 39).
function stillOwed(source: string, of: string): number {
    return owedIn(source, of).lines.filter((one) => one.dropped === '').length;
}

async function levels(of: string): Promise<{ stories: Level; untranslated: Level }> {
    const before = await atBase(untranslatedFile);
    const passing = await atBase(passingFile);
    return {
        stories: {
            base: passing === undefined ? undefined : listed(passing).length,
            now: listed(await now(passingFile)).length,
        },
        untranslated: {
            base: before === undefined ? undefined : stillOwed(before, of),
            now: stillOwed(await now(untranslatedFile), of),
        },
    };
}

const plainReport = '.artifacts/port/layer.xml';
const cellReport = '.artifacts/port/layer-cells.xml';
const router = 'packages/test/route/route.ts';

// invariant: a zone runs as `make test` runs it: its plain suites by the router's `bun test`, which names the suites of
// another tier and starts none of them, then, when it holds a suite of a cell specification, `make real` runs those in
// cells on a marked guest, which refuses an unmarked host; the contract suites stay with `make mac-real`. The first
// red code is the zone's.
async function ranZone(of: string): Promise<number> {
    mkdirSync(dirname(join(root, plainReport)), { recursive: true });
    rmSync(join(root, plainReport), { force: true });
    rmSync(join(root, cellReport), { force: true });
    const plain = await run([
        'bun',
        router,
        'test',
        `./${of}`,
        ...flags,
        '--reporter=junit',
        `--reporter-outfile=${join(root, plainReport)}`,
    ]);
    const held = await linesOf(['bun', router, 'cells', `./${of}`]);
    const cells =
        held.length === 0
            ? 0
            : await run(['make', 'real', `PATHS=./${of}`, `REPORT=${join(root, cellReport)}`]);
    return plain === 0 ? cells : plain;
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
    const tests = await ranZone(zone);
    const here = facts(
        root,
        zone,
        declared,
        passed(`${await now(plainReport)}\n${await now(cellReport)}`, root),
    );
    if (typeof here === 'string') {
        process.stderr.write(`${here}\n`);
        return 2;
    }
    const found =
        macReport === undefined || macReport === ''
            ? here
            : withMac(here, passedElsewhere(await Bun.file(macReport).text(), zone));
    const compared = compares(found).length > 0;
    const differential = compared ? await run(['make', 'port-differential']) : undefined;
    const replay = compared ? await run(['bun', 'test', './specs/port/replay']) : undefined;
    const told = judged(found, { differential, replay, tests }, await levels(zone));
    for (const line of told.lines) {
        process.stdout.write(`${line}\n`);
    }
    return told.missing.length === 0 ? 0 : 1;
}

process.exitCode = await answer();
