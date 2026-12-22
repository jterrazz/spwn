import { given } from '../../../../../kernel/confirmation/confirmation.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { from } from '../../../../../kernel/failure/mode.ts';
import { inProcess } from '../../../../../kernel/record/process.ts';
import { compose } from '../../../composition.ts';

export const context = background();
export const caveat =
    'Some file systems reuse the disk identity Spwn recorded. Automatic deletion could erase a replacement disk. Turn this on only if nothing else creates machines on this Mac.';

export function setup(shelf = inProcess(), creation?: Parameters<typeof compose>[3]) {
    const lines: { at: string; rule: string; outcome: string }[] = [];
    const rules = compose(
        shelf,
        {
            lines: async () => await Promise.resolve(lines),
            keep: async (_context, _name, ended, detail) => {
                lines.push({
                    at: '2026-12-13T03:00:00Z',
                    rule: detail.rule ?? '',
                    outcome: ended === undefined ? 'done' : 'failed',
                });
            },
        },
        undefined,
        creation,
    );
    const call = async (name: string, input = {}, yes = false): Promise<unknown> => {
        const one = rules.calls.find((handler) => handler.meta().name === name);
        try {
            return await one?.invoke(yes ? given(context) : context, JSON.stringify(input));
        } catch (error) {
            return from(error).mode.code;
        }
    };
    return { call, lines, rules, shelf };
}
