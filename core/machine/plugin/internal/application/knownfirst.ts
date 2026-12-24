import type { Call } from '../../../../extension/command.ts';
import type { Plugins } from './plugins.ts';

// invariant: an install refuses a plugin no source holds before the kernel asks its word (E2E-FIX-A #13): the names
// typed are judged first, then the call is asked as it is.
export function knownFirst(call: Call, plugins: Plugins): Call {
    return (machine) => {
        const handler = call(machine);
        return {
            invoke: async (context, raw, each) => {
                const parsed: unknown = JSON.parse(raw);
                const typed: unknown =
                    typeof parsed === 'object' && parsed !== null && 'plugin' in parsed
                        ? parsed.plugin
                        : '';
                const given = Array.isArray(typed) ? typed.join(' ') : String(typed);
                await plugins.known(context, given);
                return await handler.invoke(context, raw, each);
            },
            meta: () => handler.meta(),
        };
    };
}
