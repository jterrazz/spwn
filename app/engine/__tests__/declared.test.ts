import { realKernel } from '@spwn/core/engine/system';
import { FailureError } from '@spwn/core/kernel/failure/failure';
import { mkdtempSync, readFileSync, realpathSync, rmSync } from 'node:fs';

import { declared, declaredActs } from '../declared.ts';
import { anew, composing } from '../shipped.ts';
import { actsFile, emitActs } from './__setup__/acts.ts';
import { entry } from './__setup__/entry.ts';

const homes: string[] = [];

afterAll(() => {
    for (const home of homes) {
        rmSync(home, { force: true, recursive: true });
    }
});

const kernel = realKernel((code) => {
    throw new Error('the process was asked to end', { cause: code });
});

// value: a value whose every function, at any depth, writes its path in `opened` before it is run: the kernel a
// declaration is composed over, as a recorder.
function recorder<Value extends object>(of: Value, at: string, opened: string[]): Value {
    return new Proxy(of, {
        get: (target, key, receiver): unknown => {
            const value: unknown = Reflect.get(target, key, receiver);
            const name = `${at}${String(key)}`;
            if (typeof value === 'function') {
                return (...given: unknown[]): unknown => {
                    opened.push(name);
                    return Reflect.apply(value, target, given);
                };
            }
            return typeof value === 'object' && value !== null
                ? recorder(value, `${name}.`, opened)
                : value;
        },
    });
}

// value: the names of the calls the shipped composition composes for a home of the proof's own, started in that home
// as its project.
async function shippedIn(): Promise<readonly string[]> {
    const home = realpathSync(mkdtempSync('/tmp/d'));
    homes.push(home);
    const shipping = { cwd: home, executable: entry, home, kernel, mac: false };
    const made = anew(shipping);
    const core = await composing(shipping, made, made.world, Promise.resolve([]));
    if (core instanceof FailureError) {
        throw core;
    }
    return core.calls.map((handler) => handler.meta().name).toSorted();
}

describe('declared', () => {
    test('the calls the program declares are the ones the shipped engine composes in a project, each once', async () => {
        // Given - the calls the shipped composition composes in a project
        const shipped = await shippedIn();

        // When - the program's calls are declared, nothing opened
        const names = declared(kernel).map((handler) => handler.meta().name);

        // Then - the same calls, none twice, the program's beside the core's and the extensions'
        expect(names.toSorted()).toStrictEqual([...shipped]);
        expect(new Set(names).size).toBe(names.length);
        expect(
            ['journal.show', 'library.list', 'machines.list', 'ports.list'].filter(
                (one) => !names.includes(one),
            ),
        ).toStrictEqual([]);
    });

    test('a declaration of the program opens nothing: no verb of its kernel and no door of its grounds is asked', async () => {
        // Given - a kernel and a door that record every verb and every door asked of them
        const opened: string[] = [];
        const door = async (name: string): Promise<never> => {
            opened.push(`door ${name}`);
            return await Promise.reject(new Error(`the door ${name} was asked`));
        };

        // When - the program's calls are declared over them, and every promise of the turn has settled
        const names = declared(recorder(kernel, '', opened), door).map(
            (handler) => handler.meta().name,
        );
        await Bun.sleep(0);

        // Then - the program's calls are declared, and nothing was asked of the kernel or of a door
        expect([names.length > 0, opened]).toStrictEqual([true, []]);
    });

    test('the acts the desktop’s process lets through are the ones the pages of the program declare, as generated', () => {
        // Given - the file next.rs includes, and what the program's declaration generates
        const written = readFileSync(actsFile, 'utf8');

        // Then - the file is what its source generates: a page's act added and not generated again is red here
        expect(written).toBe(emitActs(declaredActs(kernel)));
    });

    test('the acts of the program are its core parts’ and its extensions’, each once', () => {
        // Given - the kernel of this process, under a declaration that opens nothing
        const under = kernel;

        // When - the program's acts are declared
        const acts = declaredActs(under);

        // Then - an act of a part of the core and of the extensions are there, none twice, in the order of their names
        expect(
            ['machinefile.apply', 'needs.fix', 'storage.erase'].filter(
                (one) => !acts.includes(one),
            ),
        ).toStrictEqual([]);
        expect([...new Set(acts)].toSorted()).toStrictEqual([...acts]);
    });

    test('each act is listed once, in the order of its name, as the file next.rs includes', () => {
        // Given - acts given out of order and twice
        const given = ['one.b', 'two.a', 'one.a', 'two.a'];

        // Then - they are written once each, sorted, counted in the array's type
        expect(emitActs(given)).toBe(
            [
                '// value: the calls a button of a page of the program makes, the acts the desktop asks of the engine; written by',
                '// `make generate` from the pages the program lists.',
                'pub const ACTS: [&str; 3] = [',
                '    "one.a",',
                '    "one.b",',
                '    "two.a",',
                '];',
                '',
            ].join('\n'),
        );
    });
});
