import { chmodSync, existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import {
    cleaned,
    closed,
    open,
    uninstallable,
    uninstalling,
} from '../../../__tests__/engine/installed.ts';

// value: what a program that asked for the key says: the key it holds, whether it was told it made it, and its refusal.
type Said = { readonly key: string; readonly made: unknown; readonly refused: string };

// value: a program that found no key and waits to make one, until it is let go.
type Maker = { readonly letGo: () => Promise<Said> };

const decoder = new TextDecoder();

function saidOf(line: string): Said {
    const read: unknown = JSON.parse(line);
    if (typeof read !== 'object' || read === null) {
        throw new TypeError(`the program said ${line}`);
    }
    return {
        key: String(Reflect.get(read, 'key')),
        made: Reflect.get(read, 'made'),
        refused: String(Reflect.get(read, 'refused')),
    };
}

async function making(home: string, act: string): Promise<Maker> {
    const child = Bun.spawn(
        [process.execPath, join(import.meta.dir, '__fixtures__/maker.ts'), home, act],
        { stderr: 'inherit', stdin: 'pipe', stdout: 'pipe', timeout: 30_000 },
    );
    const reader = child.stdout.getReader();
    const { value } = await reader.read();
    expect(decoder.decode(value)).toBe('making\n');
    return {
        letGo: async () => {
            await child.stdin.end();
            let said = '';
            for (let one = await reader.read(); !one.done; one = await reader.read()) {
                said += decoder.decode(one.value);
            }
            return saidOf(said);
        },
    };
}

// value: a home where Spwn is installed, whose folders none but its user may write, as an engine asks of them.
function installed(): ReturnType<typeof uninstallable> {
    const place = uninstallable();
    chmodSync(join(place.home, '.local'), 0o700);
    return place;
}

function keyFile(home: string): string {
    return join(home, '.local/state/spwn-next/device.key');
}

describe('made', () => {
    afterEach(cleaned);

    test.each([
        ['key', 'key', true, false],
        ['key', 'pair', true, undefined],
        ['pair', 'key', undefined, false],
    ])(
        'a %s and a %s of two processes that both found no key hold the one the first laid',
        async (first, second, madeFirst, madeSecond) => {
            // Given - two programs on one home, each having found no key and about to make one
            const { home } = installed();
            const [one, other] = await Promise.all([making(home, first), making(home, second)]);

            // When - the first makes its key, then the second
            const before = await one.letGo();
            const file = readFileSync(keyFile(home));
            const after = await other.letGo();

            // Then - both hold the first's key, its file was never replaced, and it alone says it made it
            expect([before.refused, after.refused]).toStrictEqual(['', '']);
            expect(after.key).toBe(before.key);
            expect(readFileSync(keyFile(home)).equals(file)).toBe(true);
            expect([before.made, after.made]).toStrictEqual([madeFirst, madeSecond]);
        },
        30_000,
    );

    test('two processes let go at once hold one key, and one alone says it made it', async () => {
        // Given - two programs on one home, each having found no key and about to make one
        const { home } = installed();
        const makers = await Promise.all([making(home, 'key'), making(home, 'key')]);

        // When - both make it at once
        const [one, other] = await Promise.all(makers.map(async (maker) => await maker.letGo()));

        // Then - they hold one key, made once
        expect(one?.key).toStartWith('ecdsa-sha2-nistp256 ');
        expect(other?.key).toBe(one?.key ?? '');
        expect([one, other].filter((said) => said?.made === true)).toHaveLength(1);
    }, 30_000);

    test('an uninstall asked while an engine makes the key is refused, and takes nothing', async () => {
        // Given - an open engine about to make the key
        const place = installed();
        const maker = await making(place.home, 'key');
        const told = await uninstalling(place, { process: open });

        // When - an uninstall is confirmed, then the key is made
        const uninstalled = await told('engine', 'uninstall', '--confirm', 'uninstall');
        const said = await maker.letGo();

        // Then - it was refused since Spwn is open, and the key stands where the engine keeps it
        expect(uninstalled.at(2)).toContain('engine.still-open');
        expect([said.refused, existsSync(keyFile(place.home))]).toStrictEqual(['', true]);
    }, 30_000);

    test('a key still being made when an uninstall takes the state away is refused, and leaves no file', async () => {
        // Given - a program about to make the key, and no engine that answers
        const place = installed();
        const maker = await making(place.home, 'key');
        const told = await uninstalling(place, { process: closed });

        // When - the uninstall runs whole, then the key is made
        const [exit] = await told('engine', 'uninstall', '--confirm', 'uninstall');
        const said = await maker.letGo();

        // Then - the making was refused, and neither the key nor the folder of the state is back
        expect([exit, said.refused]).toStrictEqual([0, 'device.no-key']);
        expect(existsSync(join(place.home, '.local/state/spwn-next'))).toBe(false);
    }, 30_000);
});
