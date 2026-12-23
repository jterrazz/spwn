import type { Ran } from '../../../../../extension/machine.ts';

type State = { readonly held: Set<string> };

const done: Ran = { exit: 0, output: '' };

// value: what stands for each thing Spwn puts beside a tool, by the word its shell is named by: the mark of the tool,
// the one of what Spwn placed, and the one of what another did.
const marks = new Map([
    ['bun-link', { other: 'taken:bun', placed: 'link:bun', tool: 'bun' }],
    ['rust-toolchain', { other: 'rust:theirs', placed: 'rust:spwn', tool: 'apt:rustup' }],
]);

// value: what a Linux of the world answers when Spwn looks at Bun's link or at Rust's toolchain, puts it, or takes it
// back: each only while the state lets the real words do it.
export function followAnswers({ held }: State, argv: readonly string[]): Ran | undefined {
    const body = argv[2] ?? '';
    const named = argv[3] ?? '';
    const mark = marks.get(named);
    if (mark === undefined || argv.length !== 4) {
        return undefined;
    }
    const has = (['other', 'placed'] as const).find((one) => held.has(mark[one]));
    const state = has ?? (held.has(mark.tool) ? 'lacks' : 'soon');
    if (body.endsWith('echo "$s"')) {
        return { exit: 0, output: `${state}\n` };
    }
    if (body.includes('[ "$s" = lacks ] || exit 0') && state === 'lacks') {
        held.add(mark.placed);
    } else if (!body.includes('[ "$s" = lacks ]') && state === 'placed') {
        held.delete(mark.placed);
    }
    return done;
}
