import type { Besides } from '../../../../core.ts';
import { watch as watching } from '../../../../engine/facts/contract/facts.ts';
import { strict } from '../../../../extension/strict.ts';
import { background, withCancel } from '../../../../kernel/confirmation/context.ts';
import type { Fleet } from '../../__setup__/machines.ts';

// value: a journal the proof holds, where a rule that ran writes its line.
export function journal(): NonNullable<Besides['journal']> {
    const lines: Awaited<ReturnType<NonNullable<Besides['journal']>['lines']>>[number][] = [];
    return {
        keep: async (_context, _name, _ended, { rule }) => {
            lines.push({ at: '2026-12-23T03:01:00Z', outcome: 'done', ...(rule && { rule }) });
            await Promise.resolve();
        },
        lines: async () => await Promise.resolve(lines),
    };
}

// value: a watch of one read, how often it was told since it was last asked, and what it was told last, as JSON.
export async function watched(
    on: Fleet,
    call: string,
    input: Readonly<Record<string, string>> = {},
) {
    let [told, last] = [0, ''];
    const [context, cancel] = withCancel(background());
    const want = [JSON.stringify({ call, input })];
    const ended = on.calls
        .find((one) => one.meta().name === 'facts.watch')
        ?.invoke(context, JSON.stringify({ want }), (document) => {
            const { facts } = strict(JSON.stringify(document), watching.answers);
            told += facts.length;
            last = facts.length === 0 ? last : JSON.stringify(facts.at(-1));
        });
    const since = async (): Promise<number> => {
        await Bun.sleep(400);
        const count = told;
        told = 0;
        return count;
    };
    await since();
    return {
        last: () => last,
        left: async () => {
            cancel();
            await Promise.allSettled([ended]);
        },
        since,
    };
}
