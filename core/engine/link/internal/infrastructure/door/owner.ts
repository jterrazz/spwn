import { steppingOf } from '../../../../../kernel/call/stepping.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';

type Run = (
    context: Context,
    args: readonly string[],
    input: Uint8Array,
) => Promise<{ readonly exit: number; readonly output: string }>;

const mark = /^sha256:[a-f0-9]{64}\n$/u;

export function overSSH(app: string, run: Run) {
    const helper = `"$HOME/Applications/${app}.app/Contents/Resources/bin/spwn-engine"`;
    const installed = `"/Applications/${app}.app/Contents/Resources/bin/spwn-engine"`;
    const command = `if test -x ${helper}; then exec ${helper} connect; else exec ${installed} connect; fi`;
    // invariant: the engine's turn is lent for as long as the other Mac is waited for.
    return async (context: Context, target: string): Promise<string> => {
        const args = [
            '-T',
            '-a',
            '-oBatchMode=yes',
            '-oStrictHostKeyChecking=yes',
            '-oUpdateHostKeys=no',
            '-oClearAllForwardings=yes',
            '-oControlPath=none',
            '-oConnectTimeout=5',
            '--',
            target,
            command,
        ];
        const result = await steppingOf(context)(async (inside) => {
            const signal = AbortSignal.any([inside.signal, AbortSignal.timeout(10_000)]);
            return await run({ ...inside, signal }, args, new TextEncoder().encode('build\n'));
        });
        return result.exit === 0 && mark.test(result.output) ? result.output.trim() : '';
    };
}
