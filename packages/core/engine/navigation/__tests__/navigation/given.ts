import type { Handler } from '../../../../kernel/call/call.ts';
import { marshal } from '../../../../kernel/call/json.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import { background } from '../../../../kernel/confirmation/context.ts';
import { failed } from '../../../../kernel/failure/failure.ts';
import { Mode } from '../../../../kernel/failure/mode.ts';
import { document } from '../../../../kernel/page/page.ts';
import type { Document } from '../../../../kernel/page/page.ts';
import type { Given, Machines } from '../../composition.ts';

export const asleep = new Mode({
    code: 'disk.asleep',
    repair: 'wake it',
    type: failed,
    when: 'the machine is asleep',
});

async function disk(_context: Context, machine: string): Promise<Document> {
    if (machine === 'lab') {
        throw asleep.of(machine);
    }
    if (machine === 'odd') {
        throw new Error('block 1 is a tiles, which the pattern table does not hold');
    }
    return await Promise.resolve(document({ says: `The disk of ${machine}.` }));
}

// value: what a proof hands the brick: a page of blocks of an extension, a page of code of the core, a page of
// code of an extension given after the one it is listed before, and two machines, one of which refuses.
export function given(machines?: Machines): Given {
    return {
        machines,
        pages: [
            {
                extension: true,
                icon: 'database',
                id: 'disk',
                order: 2,
                read: disk,
                title: 'Disk',
            },
            { icon: 'grid', id: 'overview', order: 1, title: 'Overview' },
            { extension: true, icon: 'arrows', id: 'lamp', order: 1, title: 'Lamp' },
        ],
    };
}

async function images(): Promise<Document> {
    return await Promise.resolve(document({ says: '2 images' }));
}

async function templates(): Promise<Document> {
    throw await Promise.resolve(asleep.of('the templates'));
}

// value: a page read over every machine, which says the scope, the span and the machines it was
// handed, and the machine where its part is off.
export function fleet(machines: Machines): Given {
    return {
        machines,
        pages: [
            {
                every: async (
                    _context: Context,
                    scoped: readonly string[],
                    scope: string,
                    span: string,
                ) =>
                    await Promise.resolve(
                        document({ says: `${scope} ${span} ${scoped.join(',')}` }),
                    ),
                extension: true,
                icon: 'pulse',
                id: 'load',
                on: async (_context: Context, machine: string) =>
                    await Promise.resolve(machine !== 'off'),
                order: 1,
                read: async (_context: Context, machine: string, span: string) =>
                    await Promise.resolve(document({ says: `${machine} ${span}` })),
                title: 'Load',
            },
        ],
    };
}

// value: the pages read once a proof hands the brick, two lists in one group given out of their
// order, one of which its brick refuses, a list its brick does not answer yet, and an outline.
export function lists(machines: Machines): Given {
    return {
        machines,
        pages: [
            {
                group: 'Library',
                icon: 'database',
                id: 'images',
                order: 2,
                title: 'Images',
                whole: images,
            },
            {
                group: 'Library',
                icon: 'box',
                id: 'templates',
                order: 1,
                title: 'Templates',
                whole: templates,
            },
            { group: 'Store', icon: 'shapes', id: 'plugins', order: 3, title: 'Plugins' },
            {
                extension: true,
                icon: 'checklist',
                id: 'atlas',
                order: 4,
                outline: true,
                title: 'Atlas',
            },
        ],
    };
}

// value: the pages read once a proof hands the brick, a list that opens a thing under its name,
// which says what it was handed, beside one that opens nothing.
export function opening(machines: Machines): Given {
    return {
        machines,
        pages: [
            {
                group: '',
                icon: 'shapes',
                id: 'shelf',
                opens: true,
                order: 1,
                title: 'Shelf',
                whole: async (_context: Context, opened: string) =>
                    await Promise.resolve(
                        document({ says: `opened ${opened === '' ? 'nothing' : opened}` }),
                    ),
            },
            { group: '', icon: 'database', id: 'images', order: 2, title: 'Images', whole: images },
        ],
    };
}

// value: machines that are there, by their names.
export function these(...names: readonly string[]): Machines {
    return async () => await Promise.resolve(names);
}

// value: machines that could not be listed.
export const unlisted: Machines = async () => {
    throw await Promise.resolve(asleep.of('the host'));
};

export const two = these('dev', 'lab');

// value: what one call of the brick answers an input, written as the wire carries it, or the failure it threw.
export async function asked(
    handlers: readonly Handler[],
    name: string,
    input: string,
): Promise<readonly [written: string, error: unknown]> {
    const handler = handlers.find((one) => one.meta().name === name);
    if (handler === undefined) {
        throw new Error(`no call ${name}`);
    }
    try {
        return [marshal(await handler.invoke(background(), input)), undefined];
    } catch (error) {
        return ['', error];
    }
}
