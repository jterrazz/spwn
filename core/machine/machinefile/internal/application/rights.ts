import type { Command } from '../../../../engine/system/contract/local.ts';
import type { Authorized } from '../../../../engine/system/contract/root.ts';
import type { AsRoot } from '../../../../extension/key.ts';
import type { Step } from '../../../../kernel/step/step.ts';
import { rootRefused } from '../../contract/modes.ts';
import type { Keyed } from './planning.ts';

export function command(step: Step): Command {
    const [program = '', ...args] = step.run();
    return { args, program };
}

function sameRun(run: readonly string[]): (one: readonly string[]) => boolean {
    return (one) => one.length === run.length && one.every((word, at) => word === run[at]);
}

// invariant: a key that carries out its own steps runs an admin step only through the authorization the plan holds,
// and only one of its own key's admin steps that plan named, with its exact command, once each: the authorization
// covers the steps shown, as many times as they were shown. Any other is refused, a step already run is refused, and
// so is every one when the plan named none.
export function rights(authorized: Authorized | undefined, k: Keyed): AsRoot {
    const named = [...k.steps, ...k.removes]
        .filter((step) => step.root())
        .map((step) => step.run());
    const spent: string[][] = [];
    return async (context, admin) => {
        const run = admin.run();
        const at = named.findIndex(sameRun(run));
        if (authorized === undefined || !admin.root() || (at === -1 && !spent.some(sameRun(run)))) {
            throw rootRefused.of(
                `${k.key}: ${admin.does()}: no admin step of the plan that was read`,
            );
        }
        if (at === -1) {
            throw rootRefused.of(
                `${k.key}: ${admin.does()}: it ran once already, as the plan named it`,
            );
        }
        spent.push(...named.splice(at, 1));
        const ran = await authorized.run(context, command(admin));
        return {
            exit: ran.exit,
            output: ran.output,
            ...(ran.errors ? { errors: ran.errors } : {}),
        };
    };
}
