import { forget } from '@spwn/core/engine/device/contract/device';
import { bindPlan } from '@spwn/core/kernel/call/call';
import type { Handler } from '@spwn/core/kernel/call/call';
import { background } from '@spwn/core/kernel/confirmation/context';
import { remove } from '@spwn/core/machine/machine/contract/machines';
import { signOut } from '@spwn/extensions/accounts/contract/signins';

import { Run } from '../../../../application/command/run.ts';
import type { Engine } from '../../../../application/gateway/engine.ts';
import { pipe } from '../../../../infrastructure/outbound/terminal/terminal.ts';
import { drawn, sayings } from '../../__setup__/run.ts';

const never = async (): Promise<never> => await Promise.reject(new Error('it ran'));

// value: the calls that ask before they act on what a person named, by the input that names it.
const asking: readonly (readonly [string, Handler])[] = [
    ['name', bindPlan(remove, never, never)],
    ['device', bindPlan(forget, never, never)],
    ['service', bindPlan(signOut, never, never)],
];

// value: what the command line prints when a call is asked about a name with no word, as text or as data.
async function printed(engine: Engine, ...args: readonly string[]): Promise<string> {
    const { data, drawn: text, errors, out } = drawn(sayings(), pipe);
    await new Run({ data, drawn: text, engine }).do(background(), ['demo', ...args]);
    return `${out.said}${errors.said}`;
}

// value: this file is a program of its own, so that a proof runs it as each channel: it prints, for each
// name it is given and each call, whether the text and the data name it so.
const said: (readonly [string, boolean, boolean])[] = [];
for (const name of process.argv.slice(2)) {
    for (const [input, handler] of asking) {
        const engine: Engine = {
            ask: async (context) => {
                await handler.invoke(context, JSON.stringify({ [input]: name }));
            },
        };
        const [text, data] = [await printed(engine), await printed(engine, '--json')];
        said.push([name, text.includes(` ${name}`), data.includes(` ${name}`)]);
    }
}
process.stdout.write(JSON.stringify(said));
