import { bind } from '../../kernel/call/call.ts';
import type { Handler } from '../../kernel/call/call.ts';
import type { Runner } from '../system/contract/local.ts';
import { ask, list, tell } from './contract/permissions.ts';
import type { Told } from './internal/application/gateway/gateway.ts';
import { Permissions } from './internal/application/permissions.ts';
import { Settings } from './internal/infrastructure/macos/settings.ts';
import { Heard } from './internal/infrastructure/memory/heard.ts';

// value: what the window of the app told the engine, which a proof hands the brick in place of the window.
export type { Told } from './internal/application/gateway/gateway.ts';

// invariant: the brick answers for the Mac the engine runs on, never for a machine: its calls take no machine, the one
// command it runs goes through the door it is handed, and what the window tells is held by this engine's memory alone,
// read by its list (plan amendment 195 (b)).
export function compose(mac: Runner | undefined): readonly Handler[] {
    const heard = new Heard();
    const permissions = new Permissions({ settings: new Settings(mac), told: heard });
    return [
        ...bound(permissions),
        bind(tell, async (context, input) => await permissions.tell(context, input, heard)),
    ];
}

// value: the list and the ask, with what the window told read from where a proof says.
export function over(mac: Runner | undefined, told: Told): readonly Handler[] {
    return bound(new Permissions({ settings: new Settings(mac), told }));
}

function bound(permissions: Permissions): readonly Handler[] {
    return [
        bind(list, async (context) => await permissions.list(context)),
        bind(ask, async (context, input) => await permissions.ask(context, input)),
    ];
}
