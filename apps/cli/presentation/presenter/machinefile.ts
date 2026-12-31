import { pasted } from '@spwn/core/kernel/step/pasted';

import { cell, plain } from '../ui/view.ts';
import type { Block, Fields, View } from '../ui/view.ts';
import { held, list, text, yes } from './read.ts';

function where(document: unknown): Fields {
    return {
        fields: [
            { label: 'machine', value: cell(text(document, 'machine'), 'strong') },
            { label: 'file', value: plain(text(document, 'file')) },
            { label: 'plan', value: cell(text(document, 'digest'), 'muted') },
        ],
        kind: 'fields',
    };
}

// value: the words of a command that acts on the machine and the part of its life a document names: `--on` for its
// machine, This Mac too, so it acts there whatever machine the terminal uses; `--phase` for a plan of another part
// than apply, so the apply plans what was shown.
function on(document: unknown): string {
    const machine = text(document, 'machine');
    const phase = text(document, 'phase');
    return `${machine === '' ? '' : ` --on ${pasted(machine)}`}${phase === '' ? '' : ` --phase ${pasted(phase)}`}`;
}

// value: what a step does, as a person approves it: an admin step, which runs as root, says so, and so does a step
// that takes back what Spwn installed under a key the file no longer lists.
export function does(step: unknown): string {
    const marks = [yes(step, 'root') ? '(admin)' : '', yes(step, 'removes') ? '(takes back)' : ''];
    return [text(step, 'does'), ...marks].filter((word) => word !== '').join(' ');
}

function noticesOf(document: unknown) {
    return list(document, 'notices').map((notice) => [
        cell(text(notice, 'key'), 'strong'),
        plain(text(notice, 'says')),
    ]);
}

// invariant: a plan is said as a person reads it: each step by what it does under its key, marked when it runs as
// root or takes back, never the command a manager runs, which `--json` carries; then the one line that applies it, by
// its digest, or that there is nothing to do when it holds no step, named by the program a person runs.
export function plan(document: unknown, program: string): View {
    const steps = list(document, 'steps');
    const rows = steps.map((step) => [cell(text(step, 'key'), 'strong'), plain(does(step))]);
    const notices = noticesOf(document);
    const empty =
        notices.length === 0 ? 'nothing to do: the machine is as the file says' : 'no steps to run';
    const next =
        steps.length === 0
            ? empty
            : `apply it: \`${program} machinefile apply ${pasted(text(document, 'file'))}${on(document)} --seen ${text(document, 'digest')} --yes\``;
    const blocks: Block[] = [
        where(document),
        ...(rows.length === 0 ? [] : [{ columns: ['key', 'does'], kind: 'table' as const, rows }]),
        ...(notices.length === 0
            ? []
            : [{ columns: ['key', 'notice'], kind: 'table' as const, rows: notices }]),
        { kind: 'lines', lines: [cell(next, 'accent')] },
    ];
    return { blocks };
}

// value: what a step's manager said, in one line: its last line that says anything, or that it said nothing.
function summed(output: string): string {
    const lines = output
        .split('\n')
        .map((line) => line.trim())
        .filter((line) => line !== '');
    return lines.at(-1) ?? 'done';
}

// invariant: an apply, and an update, which answers what an apply does, says one line per step, what it did and the
// last line its manager wrote; the whole of what each manager wrote is in `--json`. One that ran no step says so.
export function applied(document: unknown): View {
    const steps = list(document, 'steps');
    const rows = steps.map((step) => [
        cell(text(step, 'key'), 'strong', 'fine'),
        plain(text(step, 'does')),
        cell(summed(text(step, 'output')), 'muted'),
    ]);
    const blocks: Block[] =
        rows.length === 0
            ? [
                  where(document),
                  { kind: 'lines', lines: [cell('nothing to do: no step ran', 'muted')] },
              ]
            : [where(document), { columns: ['key', 'done', 'said'], kind: 'table', rows }];
    const notices = noticesOf(document);
    if (notices.length > 0) {
        blocks.push({ columns: ['key', 'notice'], kind: 'table', rows: notices });
    }
    return { blocks };
}

// invariant: a validation says whether every file is valid, then one row per thing a file refuses, as one sentence: the
// key, or the file when none is named, what is wrong, then the repair; a file that refuses nothing says so on its row. What a file holds that does nothing has a table of its own.
export function validated(document: unknown): View {
    const rows = list(document, 'files').flatMap((file) => {
        const named = cell(text(file, 'file'), 'strong');
        const refused = list(file, 'refused');
        return refused.length === 0
            ? [[named, cell('nothing refused', 'muted', 'fine')]]
            : refused.map((one) => {
                  const place = text(one, 'place');
                  return [
                      named,
                      plain(
                          `${place === '' ? 'the file' : place}: ${text(one, 'says')}; repair: ${text(one, 'write')}`,
                      ),
                  ];
              });
    });
    const notices = list(document, 'files').flatMap((file) =>
        list(file, 'notices').map((said) => [
            cell(text(file, 'file'), 'strong'),
            plain(String(said)),
        ]),
    );
    const valid = held(document, 'valid') === true;
    return {
        blocks: [
            {
                fields: [
                    {
                        label: 'valid',
                        value: cell(valid ? 'yes' : 'no', '', valid ? 'fine' : 'broken'),
                    },
                ],
                kind: 'fields',
            },
            ...(rows.length === 0
                ? []
                : [{ columns: ['file', 'refused'], kind: 'table' as const, rows }]),
            ...(notices.length === 0
                ? []
                : [{ columns: ['file', 'notice'], kind: 'table' as const, rows: notices }]),
        ],
    };
}
