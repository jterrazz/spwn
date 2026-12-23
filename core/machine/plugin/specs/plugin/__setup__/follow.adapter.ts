import type { Ran } from '../../../../../extension/machine.ts';

type State = { readonly held: Set<string> };

const done: Ran = { exit: 0, output: '' };

// value: what stands for each thing Spwn puts beside a tool, by the word its shell is named by: the mark of the tool,
// the one of what Spwn placed, the one of what another did, and the ones of a toolchain cut midway, by Spwn or not. Only
// rustup takes back what it fetched (`alone`).
const marks = new Map([
    [
        'bun-link',
        { alone: 'placed', cut: '', mute: '', other: 'taken:bun', placed: 'link:bun', tool: 'bun' },
    ],
    [
        'rust-toolchain',
        {
            alone: 'lone',
            cut: 'rust:cut',
            mute: 'rust:mute',
            other: 'rust:theirs',
            placed: 'rust:spwn',
            tool: 'apt:rustup',
        },
    ],
]);

type Mark = {
    readonly alone: string;
    readonly cut: string;
    readonly mute: string;
    readonly other: string;
    readonly placed: string;
    readonly tool: string;
};

function stateIn(held: ReadonlySet<string>, mark: Mark): string {
    const has = (['other', 'cut', 'mute', 'placed'] as const).find((one) => held.has(mark[one]));
    if (held.has(mark.tool)) {
        return has ?? 'lacks';
    }
    return has === 'placed' ? mark.alone : (has ?? 'soon');
}

// value: what a Linux of the world answers when Spwn looks at Bun's link or at Rust's toolchain, puts it, or takes it
// back: each only while the state lets the real words do it.
export function followAnswers({ held }: State, argv: readonly string[]): Ran | undefined {
    const body = argv[2] ?? '';
    const named = argv[3] ?? '';
    const mark = marks.get(named);
    if (mark === undefined || argv.length !== 4) {
        return undefined;
    }
    const state = stateIn(held, mark);
    if (body.endsWith('echo "$s"')) {
        return { exit: 0, output: `${state}\n` };
    }
    const puts = body.includes('[ "$s" = lacks ]');
    if ([puts ? 'lacks' : 'placed', 'cut'].includes(state)) {
        held.delete(mark.cut);
        held.delete(mark.placed);
        for (const one of puts ? [mark.placed] : []) {
            held.add(one);
        }
    }
    return done;
}
