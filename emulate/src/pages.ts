import { posix } from 'node:path';

import { fixture, programOf } from './case.ts';
import type { Case } from './case.ts';
import { casesOf, givenBy, row, runnable } from './corpus.ts';
import type { Corpus } from './corpus.ts';
import type { Program } from './define.ts';
import { bullets, code, heading, stream } from './markdown.ts';
import { name as claimName } from './program.ts';
import type { Slice } from './slice.ts';
import type { System } from './systems.ts';

function stem(path: string): string {
    return posix.basename(path).replace(/\.spec\.yaml$/u, '');
}

function statusOf(corpus: Corpus, path: string): string {
    const lines = runnable(corpus, path).map((system) => {
        const attested = row(corpus, system.name, path);
        if (attested === undefined) {
            return `${system.name}: pending, no real run attested it`;
        }
        const on = [attested.release, attested.version].filter((field) => field !== '');
        return `${system.name}: attested by runner ${code(attested.runner.slice(0, 8))} on ${on.join(', ')}, at ${attested.at}`;
    });
    return lines.length === 0 ? '- no system runs it' : bullets(lines);
}

function started(word: string, variables: Readonly<Record<string, string>>): string {
    if (word === 'given') {
        const slices = Object.entries(variables).map(
            ([slice, value]) => `${code(slice)} as ${code(value)}`,
        );
        return `Starts from the slices ${slices.join(', ')}.`;
    }
    const set = Object.entries(variables).map(([key, value]) => code(`${key}=${value}`));
    return `Starts ${code(word)}${set.length === 0 ? '' : ` with ${set.join(', ')}`}.`;
}

function givenOf(corpus: Corpus, path: string, one: Case): string[] {
    const files = Object.keys(fixture(corpus.tree, posix.dirname(path), one.fixture)).toSorted();
    const systems = runnable(corpus, path)
        .map((system) => system.name)
        .join(' and ');
    const kernel = one.kernel === '' ? '' : `, as a case of the ${one.kernel} kernel alone`;
    const laid = files.length === 0 ? 'no file' : files.map((file) => code(file)).join(', ');
    return [
        `Runs on ${systems}${kernel}.`,
        ...(one.fixture === ''
            ? []
            : [`Ground: ${code(one.fixture)}, which lays ${laid} as the home.`]),
        ...(one.env.length === 0
            ? []
            : [`Environment: ${one.env.map((each) => code(each)).join(', ')}.`]),
        ...one.serve.flatMap((entry) =>
            Object.entries(entry).map(([word, variables]) => started(word, variables)),
        ),
    ];
}

function caseBlocks(corpus: Corpus, path: string, level: number): string[] {
    const one = corpus.found[path];
    if (one === undefined) {
        return [];
    }
    const program = programOf(path);
    return [
        heading(level, stem(path)),
        ...(one.description === '' ? [] : [one.description]),
        `Case file: ${code(path)}`,
        bullets(givenOf(corpus, path, one)),
        ...one.runs.flatMap((run, at) => [
            `Run ${at + 1}: ${code(`${program} ${run.command}`.trim())}, which answers exit ${run.exit}.`,
            ...stream('Its input', run.stdin),
            ...stream('Standard output', run.stdout),
            ...stream('Standard error', run.stderr),
        ]),
        'Status:',
        statusOf(corpus, path),
    ];
}

function claimLine(
    corpus: Corpus,
    program: Program,
    claim: Program['claims'][number],
    on: readonly System[],
): string {
    const named = claimName(claim, program.program);
    const states = on.map((system) => {
        if (corpus.attested.claims[system.name]?.includes(named) === true) {
            return `attested on ${system.name}`;
        }
        if (corpus.attested.unattested.includes(`${system.name}: ${named}`)) {
            return `unattested on ${system.name}`;
        }
        return `run by no case on ${system.name}`;
    });
    const keyed = claim.keyed === true ? ', its output JSON whose members come in any order' : '';
    return `${code(named)}: ${states.join(', ')}${keyed}`;
}

function declaredLine(program: Program | undefined): string[] {
    const declared = program?.declared;
    return declared === undefined
        ? []
        : [
              `Declared by ${declared.by} on ${declared.at}: ${declared.why}. No real system has it, so there is no real answer to attest.`,
          ];
}

// value: how a program's page points at a slice, which is a page of its own for the package and a heading of the same
// page for an extension.

export type Pointing = (name: string) => string;

export function programBlocks(
    corpus: Corpus,
    program: string,
    level: number,
    slice: Pointing,
): string[] {
    const model = corpus.programs.find((each) => each.program === program);
    const on = corpus.systems.filter((system) => system.capabilities.includes(program));
    const found = casesOf(corpus, program);
    const slices = model?.slices ?? [];
    return [
        heading(level, program),
        model?.description ?? `${code(program)} has cases and no definition of its own.`,
        `Runs on ${on.length === 0 ? 'no system' : on.map((system) => system.name).join(' and ')}.`,
        ...(slices.length === 0
            ? []
            : [
                  `Slices of the state it declares: ${slices.map((each) => `[${each.name}](${slice(each.name)})`).join(', ')}.`,
              ]),
        ...declaredLine(model),
        ...(model === undefined
            ? []
            : [
                  heading(level + 1, 'Claims'),
                  bullets(model.claims.map((claim) => claimLine(corpus, model, claim, on))),
              ]),
        heading(level + 1, 'Cases'),
        ...(found.length === 0
            ? ['No case runs it.']
            : found.flatMap((path) => caseBlocks(corpus, path, level + 2))),
    ];
}

export function sliceBlocks(
    corpus: Corpus,
    slice: Slice<unknown>,
    link: (program: string) => string,
): string[] {
    const touching = corpus.programs
        .filter((each) => each.slices.includes(slice))
        .map((each) => each.program)
        .toSorted();
    const given = givenBy(corpus, slice.name);
    return [
        slice.description,
        `It starts as ${code(JSON.stringify(slice.initial()))}.`,
        touching.length === 0
            ? 'No program declares it.'
            : `Programs that declare it: ${touching.map((each) => `[${each}](${link(each)})`).join(', ')}.`,
        ...(given.length === 0
            ? []
            : [`Cases that start from it: ${given.map((each) => code(each)).join(', ')}.`]),
    ];
}
