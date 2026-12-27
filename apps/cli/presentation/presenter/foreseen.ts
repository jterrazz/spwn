import { cell, plain } from '../ui/view.ts';
import type { Block, View } from '../ui/view.ts';
import { does, plan } from './machinefile.ts';
import { held, list, text, yes } from './read.ts';

function words(values: readonly unknown[]): string {
    return values.filter((one) => typeof one === 'string').join(', ');
}

function table(columns: readonly string[], rows: readonly (readonly ReturnType<typeof cell>[])[]) {
    return rows.length === 0 ? [] : [{ columns: [...columns], kind: 'table' as const, rows }];
}

// value: who named the system a preview was read for.
const named = new Map([
    ['assumed', ', assumed: neither the file nor its image names a system'],
    ['file', ', as the file says'],
    ['flag', ', as asked'],
    ['image', ', as its image says'],
]);

// value: the system a preview was read for, its parts a word apart, and who named it.
function targeted(document: unknown): string {
    const target = held(document, 'target');
    const [distro, system] = [text(target, 'distro'), text(target, 'system')];
    const parts = [distro === system ? '' : distro, system, text(target, 'release')];
    const said = [...parts, text(target, 'arch')].filter((word) => word !== '').join(' ');
    return `${said}${named.get(text(target, 'by')) ?? ''}`;
}

// value: what a manager is asked for a plugin: each name with its version, or none for a plugin with no package.
function asked(plugin: unknown): string {
    return list(plugin, 'packages')
        .map((one) => `${text(one, 'name')} (${text(one, 'version')})`)
        .join(', ');
}

// invariant: a preview is said as a person reads it before any machine exists: each plugin with how it is installed,
// whether as administrator inside the machine, and what it fetches; each step by its words; each value the file
// declares; every source by its sum; then what only the machine can say, and the one line that creates it.
export function previewed(document: unknown, program: string): View {
    const plugins = list(document, 'plugins').map((one) => [
        cell(text(one, 'name'), 'strong'),
        plain(text(one, 'summary')),
        plain([text(one, 'manager'), asked(one)].filter((word) => word !== '').join(': ')),
        plain(yes(one, 'admin') ? 'administrator' : 'user'),
        plain(words(list(one, 'fetches'))),
        plain(words(list(one, 'requires'))),
    ]);
    const steps = list(document, 'steps').map((one) => [
        cell(text(one, 'key'), 'strong'),
        plain(does(one)),
    ]);
    const values = list(document, 'values').map((one) => [
        cell(text(one, 'key'), 'strong'),
        plain(JSON.stringify(held(one, 'value'))),
        cell(text(one, 'from'), 'muted'),
    ]);
    const sources = list(document, 'sources').map((one) => [
        cell(text(one, 'kind'), 'muted'),
        plain(text(one, 'name')),
        cell(text(one, 'digest'), 'muted'),
    ]);
    const unknown = [...list(document, 'unknown'), ...list(document, 'notices')].map((one) => [
        cell(text(one, 'key'), 'strong'),
        plain(text(one, 'says')),
    ]);
    const digest = text(document, 'digest');
    const tied = yes(document, 'coverable') ? ` --preview ${digest} --press <word>` : '';
    const next = `create it: \`${program} machines create <name> --from ${text(document, 'file')}${tied}\``;
    const blocks: Block[] = [
        {
            fields: [
                { label: 'file', value: cell(text(document, 'file'), 'strong') },
                { label: 'for', value: plain(targeted(document)) },
                {
                    label: 'one yes can cover it',
                    value: plain(yes(document, 'coverable') ? 'yes' : 'no'),
                },
                { label: 'preview', value: cell(digest, 'muted') },
            ],
            kind: 'fields',
        },
        ...table(
            ['plugin', 'what it is', 'installed by', 'runs as', 'fetches', 'requires'],
            plugins,
        ),
        ...table(['key', 'does'], steps),
        ...table(['key', 'value', 'from'], values),
        ...table(['source', 'name', 'sum'], sources),
        ...table(['key', 'known on the machine alone'], unknown),
        { kind: 'lines', lines: [cell(next, 'accent')] },
    ];
    return { blocks };
}

// invariant: a coverage says first whether the plan does only what the preview showed, then each difference, each
// step left out, and the plan itself as `machinefile plan` says it, with the line that applies it.
export function covered(document: unknown, program: string): View {
    const is = yes(document, 'covered');
    const rows = [
        ...list(document, 'differences').map((one) => [
            cell('differs', 'strong', 'broken'),
            plain(words([one])),
        ]),
        ...list(document, 'absent').map((one) => [cell('left out', 'muted'), plain(words([one]))]),
    ];
    return {
        blocks: [
            {
                fields: [
                    {
                        label: 'covered',
                        value: cell(is ? 'yes' : 'no', '', is ? 'fine' : 'broken'),
                    },
                    { label: 'preview', value: cell(text(document, 'preview'), 'muted') },
                ],
                kind: 'fields',
            },
            ...table(['', 'what'], rows),
            ...plan(held(document, 'plan'), program).blocks,
        ],
    };
}
