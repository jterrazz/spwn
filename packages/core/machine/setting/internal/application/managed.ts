import { createHash } from 'node:crypto';

import type { Mark } from '../../../../kernel/secret/mark.ts';
import { screen } from '../../../../kernel/secret/screen.ts';
import { hold } from '../../../../kernel/secret/value.ts';
import { writes, writesUnknown } from '../../../../kernel/step/step.ts';
import type { Step } from '../../../../kernel/step/step.ts';
import type { Effect } from '../../../../plugin/plugin.ts';
import { placement, said, withdrawal } from './blocks.ts';
import type { At, Last } from './blocks.ts';
import type { Change } from './text.ts';

const limit = 2048;

function marked(lines: readonly string[], sign: string): string[] {
    return lines.map((line) => `${sign} ${line}`);
}

// invariant: the block writer changes one contiguous region. Omit all surrounding lines,
// including the owner's unterminated last line when appending the first block.
function difference({ was, is, block }: Change): string[] {
    if (was === is) {
        return [];
    }
    const append = is.startsWith(was);
    const before = append ? [] : was.split('\n');
    const after = (append ? is.slice(was.length) : is).split('\n');
    if (append) {
        after.pop();
    }
    let start = 0;
    while (start < before.length && before[start] === after[start]) {
        start += 1;
    }
    while (before.length > start && after.length > start && before.at(-1) === after.at(-1)) {
        before.pop();
        after.pop();
    }
    return [block.file, ...marked(before.slice(start), '-'), ...marked(after.slice(start), '+')];
}

// invariant: when the lines cannot be shown, no field of the step carries them or the value: its words name the mark of
// the change in place of the value (`Machine.mark`), so its digest still binds it and helps nobody guess a short value,
// and the act is handed the value apart. The step is given the sum of the change, which it never prints, so a plan read
// again once the engine started anew says it ended with it.
export async function managed(
    at: At & { readonly mark: Mark },
    effect: Effect,
    last: Last,
    value?: string,
): Promise<readonly [step: Step, changes: readonly Change[]]> {
    const changes =
        value === undefined
            ? await withdrawal(at, effect, last.last)
            : await placement(at, effect, value, last);
    const words = (shown: string | undefined): readonly string[] =>
        shown === undefined
            ? ['settings', 'unset', effect.name]
            : ['settings', 'set', effect.name, shown];
    const action = value === undefined ? `take back ${effect.name}` : `set ${effect.name}`;
    const does = value === undefined ? action : `${action} to ${value}`;
    const left = value === undefined ? changes.flatMap((c) => said(c, 'take') ?? []) : [];
    const kept = left.length === 0 ? [] : [`${left.join(', then ')}, and stop managing it`];
    const text = [does, ...kept, ...changes.flatMap(difference)].join('\n');
    const large = new TextEncoder().encode(text).length > limit;
    if (large || screen(text)[1] || /[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/u.test(text.replaceAll('\n', ''))) {
        const why = large
            ? 'managed text is too large to show'
            : 'managed text cannot be shown safely';
        const held = hold('', createHash('sha256').update(text).digest());
        const mark = at.mark(held);
        const run = words(value === undefined ? undefined : `(value withheld, mark ${mark})`);
        return [
            writesUnknown(`${action} (unknown changes ${mark.slice(0, 16)})`, run, why).given(held),
            changes,
        ];
    }
    const files = changes.filter((c) => c.was !== c.is).map((c) => c.block.file);
    return [writes(text, words(value), ...files), changes];
}
