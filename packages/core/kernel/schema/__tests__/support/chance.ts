// value: a document made by chance from a seed, one that people could write, with the names its list
// holds.
export type Made = {
    readonly names: readonly string[];
    readonly raw: string;
};

export type Chance = (below: number) => number;

export function chanceOf(seed: number): Chance {
    let state = seed;
    return (below) => {
        state = (state * 48_271) % 2_147_483_647;
        return state % below;
    };
}

function among<T>(chance: Chance, choices: readonly [T, ...T[]]): T {
    return choices[chance(choices.length)] ?? choices[0];
}

function itemLines(chance: Chance, name: string, lead: string): readonly string[] {
    const under = ' '.repeat(lead.length);
    const inner = among(chance, ['', '', '', `${under}# inside ${name}`]);
    return among<readonly string[]>(chance, [
        [`${lead}${name}`],
        [`${lead}'${name}'`],
        [`${lead}"${name}"`],
        [`${lead}{ name: '${name}', via: "a # b" }`],
        [`${lead}{name: ${name}, via: [x, y]}`],
        [`${lead}{ name: ${name},`, `${under}  via: z }`],
        [
            `${lead}name: ${name}`,
            ...(inner === '' ? [] : [inner]),
            `${under}via: |`,
            `${under}  # text`,
        ],
        [`${lead}via: x`, `${under}name: "${name}"`],
        [`${lead}>-`, `${under}${name}`],
    ]);
}

// value: comments between two lines, at any column under `most`: deeper, they would be the text of a `|` above them.
function comment(chance: Chance, indent: string, id: string, most = 12): readonly string[] {
    const [one, two] = [' '.repeat(chance(most)), ' '.repeat(chance(most))];
    return among<readonly string[]>(chance, [
        [],
        [],
        [],
        [`${indent}# note ${id}`],
        [`${indent}# note ${id}`, `${indent}# - 'x${id}'`],
        ['', `${indent}# é😀 ${id}`],
        [`# margin ${id}`],
        [`${one}# any ${id}`],
        [`${one}# any ${id}`, `${two}# more ${id}`],
        ['', `${one}# apart ${id}`, ''],
        [''],
    ]);
}

function blockList(chance: Chance, names: readonly string[], indent: string): readonly string[] {
    const dash = `${indent}-${' '.repeat(1 + chance(3))}`;
    let most: number | undefined;
    const all = names.flatMap((name, at) => {
        const above = comment(chance, indent, `${name}-${String(at)}`, most);
        const lines = [...itemLines(chance, name, dash)];
        const barred = lines.some((line) => /\||>-/u.test(line));
        most = barred ? dash.length : undefined;
        const last = lines.length - 1;
        if (chance(4) === 0 && !barred) {
            lines[last] = `${lines[last] ?? ''} # beside ${name}`;
        }
        return [...above, ...lines];
    });
    return [...all, ...comment(chance, indent, 'end', most)];
}

function flowList(chance: Chance, names: readonly string[]): string {
    const items = names.map((name) =>
        among(chance, [name, `'${name}'`, `"${name}"`, `{ name: ${name}, via: 'a, ]' }`]),
    );
    const end = names.length > 0 && chance(5) === 0 ? ',' : '';
    return `[${items.join(among(chance, [', ', ',', '  ,  ']))}${end}]`;
}

const before = [
    'kind: box',
    "summary: 'Kept: a box, of the café # not a comment'",
    'size: { cpus: 4, memory: 8G }',
    'size:\n  cpus: 4 # few\n  # note size\n  memory: 8G',
    'text: |\n  - i0\n  # not a comment',
    'text: |+\n  kept\n\n',
    'other:\n    - i0\n    - i1',
    '# note alone\n\nkind: box',
] as const;

export function madeOf(chance: Chance): Made {
    const names = Array.from({ length: chance(6) }, (_, at) => `i${String(at)}`);
    const indent = ' '.repeat(among(chance, [0, 2, 4, 5]));
    const beside = among(chance, ['', '', ' # beside the key']);
    const flow = chance(4) === 0 || (names.length === 0 && chance(2) === 0);
    const list = flow
        ? [`tools: ${flowList(chance, names)}${beside}`, ...comment(chance, indent, 'end')]
        : [`tools:${beside}`, ...blockList(chance, names, indent)];
    const lines = [
        among(chance, before),
        ...list,
        ...(chance(2) === 0 ? ['after: 1', ...comment(chance, '', 'last')] : []),
    ];
    const text = lines.join('\n') + among(chance, ['', '\n', '\n', '\n\n']);
    const raw = among(chance, ['', '', '', '\u{FEFF}']) + text;
    return { names, raw: chance(3) === 0 ? raw.replaceAll('\n', '\r\n') : raw };
}
