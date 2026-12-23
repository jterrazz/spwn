import { example } from '@spwn/extensions/example';

import { runAsRoot } from '../../../../../extension/extension.ts';
import type { Extension } from '../../../../../extension/extension.ts';
import { thisMac } from '../../../../../extension/machine.ts';
import type { Home, Machine } from '../../../../../extension/machine.ts';
import { writes } from '../../../../../extension/vocabulary.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { inProcess } from '../../../../../kernel/record/process.ts';
import type { Files } from '../../../../system/contract/files.ts';
import type { RootPort } from '../../../../system/contract/root.ts';
import type { Histories, Place } from '../gateway/histories.ts';
import { handle, homedOf, noFleet } from '../handle.ts';
import type { Fleet, Port } from '../handle.ts';
import { unkept } from '../keeping.ts';
import { openSwitches } from '../rows.ts';
import { Switches } from '../switches.ts';

function key(at: Place): string {
    return `${at.history}/${at.machine}`;
}

// value: the door of a home of the proofs, which is never opened.
async function files(): Promise<Files> {
    return await Promise.reject(new Error('the door of the proof opens nothing'));
}

// value: histories held in memory, each machine's documents by the store of the history and the machine.
function heldHistories(): Histories {
    const held = new Map<string, readonly string[]>();
    return {
        append: async (_context, at, document) => {
            held.set(key(at), [...(held.get(key(at)) ?? []), document]);
            await Promise.resolve();
        },
        read: async (_context, at) => await Promise.resolve(held.get(key(at)) ?? []),
    };
}

// value: the engine's own handle of a part on a machine, over the histories and the home given, and the port of root
// when one is handed.
function handed(given: {
    readonly fleet?: Fleet;
    readonly histories: Histories;
    readonly homed: (() => Promise<Home>) | undefined;
    readonly machine: string;
    readonly of: Extension;
    readonly port?: Port;
}): Machine {
    const switches = new Switches({
        book: () => openSwitches(inProcess()),
        declared: async () => await Promise.resolve(['', '', false] as const),
        locate: noFleet.locate,
        names: [],
        opted: [],
    });
    return handle({
        creation: given.machine,
        facts: { arch: '', distro: '', like: [], role: 'guest', system: '', version: '' },
        fleet: given.fleet ?? noFleet,
        histories: given.histories,
        homed: given.homed,
        machine: given.machine,
        mark: () => '',
        now: () => new Date(0),
        of: given.of,
        port: given.port,
        process: 0,
        switches,
        values: new Map(),
    });
}

// value: a part that declares one plan, `raise`, under the grant to run as root.
const lifting: Extension = {
    admin: [{ does: [writes('raise it', ['pmset', '-a', '1']).asRoot()], name: 'raise' }],
    grants: [runAsRoot],
    name: 'lifter',
    summary: 'A part of the proofs that declares one plan of root.',
};

// value: a port of root that counts the times it is asked to authorize, and authorizes nothing.
function counting(heard: string[]): RootPort {
    return {
        authorize: async (_context, steps) => {
            heard.push(steps.map((step) => step.does).join(', '));
            return await Promise.reject(new Error('not authorized in this proof'));
        },
    };
}

async function messageOf(done: Promise<unknown>): Promise<string> {
    try {
        await done;
        return '';
    } catch (error) {
        return error instanceof Error ? error.message : String(error);
    }
}

// value: what asking a machine's home through the engine's own handle was refused with, and how many times the home
// of This Mac was opened.
async function asked(machine: string): Promise<readonly [string, number]> {
    let opened = 0;
    const homed = async (): Promise<Home> => {
        opened += 1;
        return await Promise.reject(new Error('the home of the proof opens nothing'));
    };
    const machined = handed({ histories: heldHistories(), homed, machine, of: example() });
    try {
        await machined.home(background());
        return ['', opened];
    } catch (error) {
        return [error instanceof Error ? error.message : String(error), opened];
    }
}

// value: a part of the proofs named `name` that keeps one history, `notes`.
function noting(name: string): Extension {
    return {
        histories: [{ description: 'The notes a part took.', keeps: 5, name: 'notes' }],
        name,
        summary: 'A part of the proofs that keeps notes.',
    };
}

describe('handle', () => {
    test('the address of a machine is the one the fleet says by its name; This Mac answers none, its fleet never asked, and nothing runs', async () => {
        // Given - the engine's own handle on dev, over a fleet that writes down what it is asked
        const heard: string[] = [];
        const fleet: Fleet = {
            address: async (_context, name) => {
                heard.push(`address ${name}`);
                return await Promise.resolve('192.168.64.7');
            },
            locate: async (_context, name) => {
                heard.push(`locate ${name}`);
                return await Promise.resolve(name);
            },
            upheld: async () => await Promise.resolve(unkept),
            run: async (_context, name, command) => {
                heard.push(`run ${name} ${command.join(' ')}`);
                return await Promise.resolve({ exit: 0, output: '' });
            },
        };
        const machined = handed({
            fleet,
            histories: heldHistories(),
            homed: undefined,
            machine: 'dev',
            of: example(),
        });

        // When - it asks where dev runs, then This Mac
        const said = [
            await machined.address(background(), 'dev'),
            await machined.address(background(), thisMac),
        ];

        // Then - the fleet's address for dev, none for This Mac, and the fleet asked dev's address alone
        expect([said, heard]).toStrictEqual([['192.168.64.7', ''], ['address dev']]);
    });

    test("the engine hands This Mac the home it opened, and a guest its own door, never This Mac's, below any scope of the API", async () => {
        // Given - the engine's own handle on dev and on This Mac, over a home that is handed

        // When - each asks its home
        const [dev, devOpened] = await asked('dev');
        const [, macOpened] = await asked(thisMac);

        // Then - dev is handed its own home and This Mac's is never opened for it; This Mac's is opened
        expect([dev, devOpened, macOpened]).toStrictEqual(['', 0, 1]);
    });

    test('a history of one part is never read by another that declares a history of the same name', async () => {
        // Given - two parts that each keep a history named notes, on the same machine, over the same histories
        const histories = heldHistories();
        const first = handed({ histories, homed: undefined, machine: 'dev', of: noting('first') });
        const second = handed({
            histories,
            homed: undefined,
            machine: 'dev',
            of: noting('second'),
        });

        // When - the first remembers a note, and each reads its notes
        await first.remember(background(), 'notes', '{"n":1}');
        const read = [
            await first.history(background(), 'notes'),
            await second.history(background(), 'notes'),
        ];

        // Then - the note is the first part's alone
        expect(read).toStrictEqual([['{"n":1}'], []]);
    });

    test('a home that is no whole path is handed to no part', () => {
        // Given - homes by their paths, the door on each never opened

        // When - the engine judges each
        const homes = ['/Users/owner', 'Users/owner', '/Users/../owner', '/Users//owner', ''].map(
            (path) => homedOf({ files, path }) !== undefined,
        );

        // Then - the absolute and clean path alone is handed
        expect(homes).toStrictEqual([true, false, false, false, false]);
    });

    test('the handle reaches the port of root for a plan its part declares alone: any other is refused, and the port is asked nothing', async () => {
        // Given - the handle of the part on dev, with a port of root that counts what it is asked
        const heard: string[] = [];
        const machine = handed({
            histories: heldHistories(),
            homed: undefined,
            machine: 'dev',
            of: lifting,
            port: async () => await Promise.resolve(counting(heard)),
        });

        // When - a plan it does not declare is asked, then the one it declares
        const other = await messageOf(machine.root(background(), 'other'));
        const raise = await messageOf(machine.root(background(), 'raise'));

        // Then - the plan it does not declare is root-refused before the port is asked; the one it declares reaches it
        expect([other, raise, heard]).toStrictEqual([
            'system.root-refused: dev',
            'not authorized in this proof',
            ['raise it'],
        ]);
    });
});
