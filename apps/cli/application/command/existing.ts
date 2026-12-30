import type { Context } from '@spwn/core/kernel/confirmation/context';

import type { Composed } from './composed.ts';

// value: the command whose answer names every machine this Mac's engine knows.
const listing = ['machines', 'list'] as const;

function heldOf(document: unknown, key: string): unknown {
    return typeof document === 'object' && document !== null
        ? Reflect.get(document, key)
        : undefined;
}

// value: the machines of an answer, each by its name, then every word `--on` finds it by; none for any other answer.
function namesOf(document: unknown): readonly (readonly string[])[] | undefined {
    const machines = heldOf(document, 'machines');
    if (!Array.isArray(machines)) {
        return undefined;
    }
    return machines.map((one: unknown) =>
        ['name', 'id', 'title']
            .map((key) => heldOf(one, key))
            .filter((word): word is string => typeof word === 'string'),
    );
}

// value: what the engine knows of a machine by its name: that it is there, or the names of those that are; none when
// no engine answers, or the one that does could not list them.
export type Known = { readonly names: readonly string[]; readonly there: boolean };

// invariant: a machine is there by the words `--on` finds it by, in any case; a command interrupted asks no more and is
// never answered as unknown.
export async function known(
    ports: Pick<Composed, 'engine'>,
    context: Context,
    machine: string,
): Promise<Known | undefined> {
    let machines: ReturnType<typeof namesOf>;
    try {
        await ports.engine?.ask(context, listing, ({ document }) => {
            machines = namesOf(document);
        });
    } catch {
        context.signal.throwIfAborted();
        return undefined;
    }
    if (machines === undefined) {
        return undefined;
    }
    const wanted = machine.toLowerCase();
    return {
        names: machines.flatMap(([name]) => (name === undefined ? [] : [name])),
        there: machines.some((words) => words.some((word) => word.toLowerCase() === wanted)),
    };
}
