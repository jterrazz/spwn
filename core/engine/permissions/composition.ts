import { bind } from '../../kernel/call/call.ts';
import type { Handler } from '../../kernel/call/call.ts';
import type { Runner } from '../system/contract/local.ts';
import { ask, list } from './contract/permissions.ts';
import type { Told } from './internal/application/gateway/gateway.ts';
import { Permissions } from './internal/application/permissions.ts';
import { Settings, untold } from './internal/infrastructure/macos/settings.ts';

// value: what the window of Spwn Next told the engine, which a proof hands the brick in place of the window.
export type { Told } from './internal/application/gateway/gateway.ts';

// invariant: the brick answers for the Mac the engine runs on, never for a machine: its two calls take no machine,
// and the one command it runs goes through the door it is handed.
export function compose(mac: Runner | undefined): readonly Handler[] {
    return over(mac, untold);
}

// value: the same calls, with what the window told read from where a proof says.
export function over(mac: Runner | undefined, told: Told): readonly Handler[] {
    const permissions = new Permissions({ settings: new Settings(mac), told });
    return [
        bind(list, async (context) => await permissions.list(context)),
        bind(ask, async (context, input) => await permissions.ask(context, input)),
    ];
}
