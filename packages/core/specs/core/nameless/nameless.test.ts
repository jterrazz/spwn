import { automations } from '@spwn/extensions/automations';
import { ports } from '@spwn/extensions/ports';
import { servers } from '@spwn/extensions/servers';
import { storage } from '@spwn/extensions/storage';
import { settled } from '@spwn/test/double';

import { serve } from '../../../kernel/command/wire.ts';
import { background } from '../../../kernel/confirmation/context.ts';
import { personAsked, shownOf } from '../../../kernel/confirmation/known.ts';
import { store, written } from '../../../machine/machine/internal/infrastructure/own/record.ts';
import { library } from '../__setup__/library.ts';
import { fleet, released } from '../__setup__/machines.ts';
import type { Fleet } from '../__setup__/machines.ts';

const encoder = new TextEncoder();
const decoder = new TextDecoder();
const onDev = { machine: 'dev' };
const plugin = { ...onDev, plugin: 'tool' };
const kept = { ...onDev, plugin: 'npm' };

// value: each call of the program that waits for a name or a word, and an input it would act on once given it.
const inputs: Readonly<Record<string, object>> = {
    'automations.remove': { machine: 'mac', label: 'com.example.sync' },
    'devices.forget': { device: 'phone' },
    'engine.uninstall': {},
    'images.delete': { image: 'macos' },
    'machinefile.apply': { ...onDev, remove: 'true', seen: 'a1' },
    'machines.delete': { name: 'dev' },
    'memory.reset': {},
    'plugins.install': plugin,
    'plugins.remove': plugin,
    'plugins.update': plugin,
    'ports.share': { ...onDev, port: '3000', to: 'public' },
    'servers.enable': onDev,
    'storage.erase': kept,
    'storage.move': kept,
};

// value: what a refusal that only waits is said by: for a name, for a word, or for a name because of a doubt.
const waits = new Set(['confirmation.name-needed', 'confirmation.word-needed', 'machine.unproved']);

// value: what a call that must read a thing before it asks is refused by when it cannot, as an erase on a stopped machine.
const unasked: Readonly<Record<string, string>> = {
    'automations.remove': 'automations.machine-off',
    'storage.erase': 'storage.machine-off',
};

// value: what a person at a terminal is refused by before any question, when the plan they would be asked with cannot be
// read; a script is still told what the call waits for.
const unplanned: Readonly<Record<string, string>> = {
    'plugins.install': 'extension.machine-unreachable',
    'plugins.remove': 'extension.machine-unreachable',
    'plugins.update': 'extension.machine-unreachable',
    'storage.move': 'storage.machine-off',
};

// value: the commands of `tart` that change a guest.
const changing = new Set(['clone', 'create', 'delete', 'exec', 'rename', 'run', 'set', 'stop']);

// value: what the engine tells of a line sent with no name.
async function told(on: Fleet, line: object): Promise<string> {
    let unread: Uint8Array | undefined = encoder.encode(`${JSON.stringify(line)}\n`);
    let said = '';
    const read = async (): Promise<Uint8Array | undefined> => {
        const next = unread;
        unread = undefined;
        return await Promise.resolve(next);
    };
    const write = (bytes: Uint8Array): void => {
        said += decoder.decode(bytes);
    };
    await serve(background(), { read, write }, on.calls);
    return said;
}

const extensions = [automations(), ports(), servers(), storage()];

afterEach(settled);

// invariant: a call that waits for a name or a word never acts without it, whoever says a person is about to type it.
describe('nameless', () => {
    afterEach(released);

    test('these calls alone wait for a name or a word', async () => {
        // Given - the calls of the program; a rebuild declares a name and is closed
        const { calls } = await fleet([], { extensions });
        const waiting = calls
            .map((one) => one.meta())
            .filter(({ erases, names, word }) => [erases, names, word].some((one) => one !== ''))
            .map(({ name }) => name)
            .filter((name) => name !== 'machines.rebuild');

        // Then - each is proved below
        expect(waiting.toSorted()).toStrictEqual(Object.keys(inputs));
    });

    test.each(Object.entries(inputs))('%s with none given only waits', async (call, input) => {
        // Given - dev and a guest Mac, stopped, and the mark a terminal sends before it asks a person
        const on = await fleet(
            [
                { name: 'dev', running: false },
                { image: 'macos', name: 'mac', running: false },
            ],
            { besides: library, extensions },
        );
        const seen = shownOf(personAsked(background()));
        const before = await on.rows();

        // When - the call is asked with no name: as a script, as that terminal, and with a yes beside the mark
        const said = [
            await told(on, { call, input }),
            await told(on, { call, input, seen }),
            await told(on, { call, confirmed: true, input, seen }),
        ];

        // Then - each time it is refused by what it waits for, or by what it could not read, and nothing changed
        const after = await on.rows();
        const codes = said.map((one) => /"code":"(?<code>[^"]+)"/u.exec(one)?.groups?.code ?? one);
        const unread = unasked[call];
        const [script = '', ...person] = codes;
        const foretold = unplanned[call];
        expect(unread === undefined ? waits.has(script) : script === unread).toBe(true);
        expect(
            person.filter((code) =>
                (foretold ?? unread) === undefined
                    ? !waits.has(code)
                    : code !== (foretold ?? unread),
            ),
        ).toStrictEqual([]);
        expect(after).toStrictEqual(before);
        expect(on.asked.flat().filter((word) => changing.has(word))).toStrictEqual([]);
    });

    test('a machine whose guest is gone is asked its name at a terminal, and the name forgets it', async () => {
        // Given - the record of a machine Spwn made and no guest of it, beside dev
        const image = 'macos';
        const lost = { guest: 'mark/1/10/1/20', id: 'lost', image, name: 'lost', system: 'macos' };
        const document = written({ ...lost, made: '2026-12-01T00:00:00Z' });
        const planted = [{ document, key: 'lost', store: store.name }];
        const on = await fleet([{ name: 'dev', running: false }], { planted });
        const seen = shownOf(personAsked(background()));
        const line = { call: 'machines.delete', input: { name: 'lost' } };

        // When - a terminal asks its delete with no name, then with the name a person typed
        const asked = await told(on, { ...line, seen });
        const typed = await told(on, { ...line, typed: 'lost' });

        // Then - the first waits for the name, and the second forgets it with no act on a guest
        expect(asked).toContain('confirmation.name-needed');
        expect(typed).toContain('Its machine is already gone. Spwn forgot it.');
        expect(on.asked.flat().filter((word) => changing.has(word))).toStrictEqual([]);
    });
});
