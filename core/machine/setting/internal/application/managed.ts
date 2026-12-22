import { createHash } from 'node:crypto';

import { screen } from '../../../../kernel/secret/screen.ts';
import { writes, writesUnknown } from '../../../../kernel/step/step.ts';
import type { Step } from '../../../../kernel/step/step.ts';
import type { Effect } from '../../../../plugin/plugin.ts';
import { deletedBlock, ownersBlock } from '../../contract/errors.ts';
import { absent, owners } from '../domain/block.ts';
import { placement, withdrawal } from './blocks.ts';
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

function checked(effect: Effect, changes: readonly Change[]): readonly Change[] {
    for (const change of changes) {
        const subject = `${effect.name}: ${change.block.file}`;
        if (change.outcome === owners) {
            throw ownersBlock.of(subject);
        }
        if (change.outcome === absent) {
            throw deletedBlock.of(subject);
        }
    }
    return changes;
}

// invariant: when the lines cannot be shown, no field of the step carries them or the value: its words name the whole
// SHA-256 of the change in place of the value, so its digest still binds it, and the act is handed the value apart.
export async function managed(
    at: At,
    effect: Effect,
    last: Last,
    value?: string,
): Promise<readonly [step: Step, changes: readonly Change[]]> {
    const changes =
        value === undefined
            ? checked(effect, await withdrawal(at, effect, last.last))
            : await placement(at, effect, value, last);
    const words = (said: string | undefined): readonly string[] =>
        said === undefined
            ? ['settings', 'unset', effect.name]
            : ['settings', 'set', effect.name, said];
    const action = value === undefined ? `take back ${effect.name}` : `set ${effect.name}`;
    const does = value === undefined ? action : `${action} to ${value}`;
    const text = [does, ...changes.flatMap(difference)].join('\n');
    const large = new TextEncoder().encode(text).length > limit;
    if (large || screen(text)[1] || /[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/u.test(text.replaceAll('\n', ''))) {
        const why = large
            ? 'managed text is too large to show'
            : 'managed text cannot be shown safely';
        const sum = createHash('sha256').update(text).digest('hex');
        const run = words(value === undefined ? undefined : `sha256:${sum}`);
        return [
            writesUnknown(`${action} (unknown changes ${sum.slice(0, 16)})`, run, why),
            changes,
        ];
    }
    const files = changes.filter((c) => c.was !== c.is).map((c) => c.block.file);
    return [writes(text, words(value), ...files), changes];
}
