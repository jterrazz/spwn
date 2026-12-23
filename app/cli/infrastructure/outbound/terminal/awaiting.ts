import { here } from '@spwn/core/engine/engine/contract/use';
import { Program } from '@spwn/core/kernel/command/command';
import { awaitedText } from '@spwn/core/kernel/command/word';
import { background } from '@spwn/core/kernel/confirmation/context';

// value: the text a command waits for after `--confirm`, read from its words as the program reads them, by calls that do
// nothing but say it: the name of what it changes, its fixed word, or This Mac when no machine is named; none for a call
// that waits for neither.
export async function awaiting(program: Program, args: readonly string[]): Promise<string> {
    let text = '';
    const calls = program.calls.map((one) => ({
        invoke: async (_context: unknown, raw: string) => {
            const meta = one.meta();
            const waits = [meta.erases, meta.names, meta.word].some((said) => said !== '');
            text = awaitedText(meta, raw) || (waits ? here : '');
            return await Promise.resolve({});
        },
        meta: () => one.meta(),
    }));
    const reading = new Program({
        alone: program.alone,
        calls,
        excepted: program.excepted,
        hidden: program.hidden,
        name: program.name,
    });
    await reading.answer(background(), args, () => undefined).catch(() => undefined);
    return text;
}
