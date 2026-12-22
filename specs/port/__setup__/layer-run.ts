import { join } from 'node:path';

import { bound } from '../../../app/cli/application/command/bound.ts';
import { onBase } from '../../__setup__/branch.ts';
import { listed } from '../../__setup__/stories.ts';
import { compares, facts, judged, owedIn, withBound, withMac } from './layer.ts';
import type { Level } from './layer.ts';
import { declaredCalls } from './readers.ts';
import { passed, passedElsewhere } from './report.ts';
import { cellReport, plainReport, ranZone } from './zone-run.ts';

const declared = declaredCalls();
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

async function linesOf(
    command: readonly string[],
): Promise<{ readonly code: number; readonly lines: readonly string[] }> {
    const child = Bun.spawn([...command], { cwd: root, stderr: 'inherit', stdout: 'pipe' });
    const text = await new Response(child.stdout).text();
    return { code: await child.exited, lines: text.split('\n').filter((line) => line !== '') };
}

async function now(path: string): Promise<string> {
    const file = Bun.file(join(root, path));
    return (await file.exists()) ? await file.text() : '';
}

// value: the lines of a zone still owed, which only fall; a line dropped by a decision is no debt (plan amendment 39).
function stillOwed(source: string, of: string): number {
    return owedIn(source, of).lines.filter((one) => one.dropped === '').length;
}

// value: the two counts that only move one way, here and as main keeps them.
async function levels(of: string): Promise<{ stories: Level; untranslated: Level }> {
    const before = onBase(untranslatedFile);
    const passing = onBase(passingFile);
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

async function answer(): Promise<number> {
    if (zone === undefined || zone === '') {
        process.stderr.write(
            'refused: LAYER is the zone to judge, as `make port-layer LAYER=core/kernel`\n',
        );
        return 2;
    }
    const refusal = facts(root, zone, declared, []);
    if (typeof refusal === 'string') {
        process.stderr.write(`${refusal}\n`);
        return 2;
    }
    const tests = await ranZone(root, zone, flags, { list: linesOf, run });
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
    const onMac =
        macReport === undefined || macReport === ''
            ? here
            : withMac(here, passedElsewhere(await Bun.file(macReport).text(), zone));
    const found = withBound(onMac, bound);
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
