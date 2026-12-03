import { realKernel } from '@spwn/core/engine/system';
import { FailureError } from '@spwn/core/kernel/failure/failure';
import { mkdtempSync, realpathSync, rmSync } from 'node:fs';

import { declared } from '../declared.ts';
import { anew, composing } from '../shipped.ts';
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
});
