import type { Extension } from '../../../../extension/extension.ts';
import { bind } from '../../../../kernel/call/call.ts';
import type { Handler } from '../../../../kernel/call/call.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import { kept } from '../../../../kernel/secret/screen.ts';
import { extensionOf, extensionsOf, noExtension } from '../../contract/extensions.ts';
import { state } from '../../contract/state.ts';
import type { Standing, Standings, StateInput } from '../../contract/state.ts';
import { unnamed } from '../../contract/switches.ts';
import type { Gate } from './active.ts';
import { build, shownExtension } from './build.ts';
import { word } from './chosen.ts';
import { standsOn } from './kind.ts';
import type { Switches } from './switches.ts';

// value: what a state is read with: the gate that starts the work of a part, the machines, and the switches.
type Read = {
    readonly gate: Gate;
    readonly locate: (context: Context, machine: string) => Promise<string>;
    readonly stopped: (context: Context, machine: string) => Promise<boolean>;
    readonly switches: Switches;
};

function whyOf(error: unknown): string {
    return kept(error instanceof Error ? error.message : String(error));
}

// value: the choices that bear on a machine, or why one could not be read: what decided stands all the same.
async function beneath(
    switches: Switches,
    context: Context,
    machine: string,
    name: string,
): Promise<Pick<Standing, 'choices' | 'says'>> {
    try {
        return { choices: await switches.chosen.every(context, machine, name) };
    } catch (error) {
        return { says: whyOf(error) };
    }
}

async function standingOf(
    given: Pick<Read, 'gate' | 'switches'>,
    context: Context,
    part: Extension,
    machine: string,
): Promise<Standing> {
    const { name } = part;
    try {
        if (!(await standsOn(given.gate, context, part, machine))) {
            return { name, state: 'absent' };
        }
        const { from, on } = await given.switches.decided(context, machine, name);
        return {
            from,
            name,
            state: word(on),
            off: await given.switches.offWould(context, machine, name),
            ...(await beneath(given.switches, context, machine, name)),
        };
    } catch (error) {
        return { name, says: whyOf(error), state: 'unread' };
    }
}

// invariant: each extension is read on its own by the gate that starts its work, so what is said is what runs: one that
// cannot be read is said so, with why, and hides no other. No switch and no file is written. The gate asks a machine what
// it is once per start, and keeps what it said, as every read of it does.
function stateOf(
    extensions: readonly Extension[],
    given: Read,
): (context: Context, input: StateInput) => Promise<Standings> {
    return async (context, input) => {
        if (input.machine === '') {
            throw unnamed.of('');
        }
        const asked = extensions.filter((one) => ['', one.name].includes(input.extension));
        if (asked.length === 0 && input.extension !== '') {
            throw noExtension.of(input.extension);
        }
        const machine = await given.locate(context, input.machine);
        const [file, unread] = await given.switches.followed(context, machine);
        return {
            machine,
            stopped: await given.stopped(context, machine),
            file,
            unread,
            extensions: await Promise.all(
                asked.map(async (part) => await standingOf(given, context, part, machine)),
            ),
        };
    };
}

// value: the calls that say the extensions of the build, one of them, and how each stands on a machine.
export function shownCalls(extensions: readonly Extension[], given: Read): readonly Handler[] {
    return [
        bind(extensionsOf, async () => await Promise.resolve(build(extensions))),
        bind(
            extensionOf,
            async (_context, input) =>
                await Promise.resolve(shownExtension(extensions, input.extension)),
        ),
        bind(state, stateOf(extensions, given)),
    ];
}
