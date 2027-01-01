import { example } from '@spwn/extensions/example';
import { settled } from '@spwn/test/double';

import { Keychain } from '../../../engine/engine/__tests__/engine/keychain-door.adapter.ts';
import { operationsWatchOf } from '../../../engine/engine/contract/operations.ts';
import { keychainFile } from '../../../engine/vault/composition.ts';
import { bindWatch } from '../../../kernel/call/call.ts';
import type { Handler } from '../../../kernel/call/call.ts';
import { named, typed } from '../../../kernel/confirmation/confirmation.ts';
import { background } from '../../../kernel/confirmation/context.ts';
import { hold } from '../../../kernel/secret/value.ts';
import { released } from '../__setup__/machines.ts';
import type { Fleet } from '../__setup__/machines.ts';
import { asking, dev, lab } from './__setup__/asking.ts';
import { full, inputs } from './__setup__/planted.ts';
import { applied, gives, guards, lay, manages, scoped, uses } from './__setup__/scoped.ts';

const pair = [
    { name: 'dev', running: false },
    { by: dev.creation, name: 'lab', running: false },
];

// value: a Mac whose owner types one value for its vault.
const world = {
    field: {
        available: async () => await Promise.resolve(true),
        typed: async () =>
            await Promise.resolve(hold('token', new TextEncoder().encode('made-up'))),
    },
    keychain: keychainFile(new Keychain(), '/proof/login.keychain-db'),
    presence: { ask: async () => await Promise.resolve('accepted' as const) },
};

async function withdrawn(on: Fleet): Promise<void> {
    lay(on, 'poem: hello\n');
    await applied(on);
}

afterEach(settled);

describe('asked', () => {
    afterEach(released);

    test('a call it may ask lifts nothing for the one that runs inside', async () => {
        // Given - dev may use the machines, and a call of use that runs others inside
        const on = await scoped(uses, pair);
        await applied(on);
        const { named: handler, through } = asking(on);
        const start = handler('machines.start');
        const inside = async (name: string): Promise<string> =>
            await through(
                {
                    invoke: async (context) =>
                        await handler(name).invoke(context, JSON.stringify(inputs[name] ?? {})),
                    meta: () => start.meta(),
                },
                { name: 'lab' },
            );

        // When - what runs inside is of a higher scope, or of the Mac alone
        const answers = [await inside('machines.delete'), await inside('machines.cleanup')];

        // Then - each is refused as its own
        expect(answers[0]).toContain('engine.scope-missing');
        expect(answers[1]).toContain('engine.mac-only');
    });

    test('a scope withdrawn while a call waited for its turn refuses it before it begins', async () => {
        // Given - dev may use the machines, and its start waits
        const on = await scoped(uses, pair);
        await applied(on);
        const { named: handler, through } = asking(on);
        const start = handler('machines.start');

        // When - the scope goes before its turn
        const waiting: Handler = {
            invoke: async (context, raw) => {
                await withdrawn(on);
                return await start.invoke(context, raw);
            },
            meta: () => start.meta(),
        };

        // Then - it is refused, and lab never ran
        await expect(through(waiting, { name: 'lab' })).resolves.toContain('engine.scope-missing');
        const [, listed] = await on.run('machines', 'list');
        expect(listed).not.toContain('running');
    });

    test('a watch ends with the scope it was opened by, and says nothing after', async () => {
        // Given - dev watches the operations, and read one
        const on = await scoped(uses, pair);
        await applied(on);
        const { through } = asking(on);
        const read: unknown[] = [];
        const tells: (() => void)[] = [];
        const first = Promise.withResolvers<undefined>();
        const watch = bindWatch(operationsWatchOf, async (context, _input, each) => {
            const tell = (): void => {
                Reflect.apply(each, undefined, [full['operations.watch']]);
            };
            tells.push(tell);
            tell();
            await new Promise((resolve) => {
                context.signal?.addEventListener('abort', resolve);
            });
        });
        const ended = through(watch, {}, (one) => {
            read.push(one);
            first.resolve(undefined);
        });
        await first.promise;

        // When - the scope goes, and the watch has more to say
        await withdrawn(on);
        const said = await ended;
        tells[0]?.();
        await Bun.sleep(0);

        // Then - it was cut with the refusal
        expect(said).toContain('engine.scope-missing');
        expect(read).toHaveLength(1);
    });

    test('no machine enters, reads or copies from one that holds a secret', async () => {
        // Given - dev may use the machines, and lab holds a secret
        const on = await scoped(uses, pair, { world });
        await applied(on);
        const granted = [
            await on.run('vault', 'add', 'token'),
            await on.run('vault', 'grant', 'token', '--to', 'lab'),
        ];
        const { calls } = asking(on);

        // When - it asks each way in, then turns it on
        const names = ['machines.exec', 'machines.ssh', 'machines.cp', 'machines.logs'];
        const answers = await Promise.all(names.map(async (one) => await calls(one, inputs[one])));
        const started = await calls('machines.start', { name: 'lab' });

        // Then - only the last is done
        expect(granted.map(([exit]) => exit)).toStrictEqual([0, 0]);
        expect(answers.filter((one) => !one.includes('engine.holds-secret'))).toStrictEqual([]);
        expect(started).toContain('"id":"lab"');
    });

    test('what only a person says or chooses is refused, and the machine stays', async () => {
        // Given - dev may manage
        const on = await scoped(manages, pair);
        await applied(on);
        const { calls } = asking(on);
        const made = { image: 'base', name: 'new' };

        // When - it types the word of a person, names the Mac, or asks beyond what the table says
        const answers = [
            await calls('machines.delete', { name: 'lab' }, named(background(), 'lab')),
            await calls('machines.delete', { name: 'lab' }, typed(background(), 'lab')),
            await calls('machines.start', { name: 'lab', wait: 'true' }),
            await calls('machines.start', { anyway: 'true', name: 'lab' }),
            await calls('machines.create', { ...made, mount: 'work' }),
            await calls('machines.create', { ...made, network: 'bridged' }),
            await calls('machines.create', { ...made, from: 'machines/dev.yaml' }),
            await calls('machines.create', { ...made, preview: 'true' }),
            await calls('machines.create', { ...made, press: 'true' }),
            await calls('machines.cp', { destination: 'lab:/tmp/a', source: './a' }),
        ];
        const unsaid = await calls('machines.delete', { name: 'lab' });

        // Then - none ran
        expect(answers.filter((one) => !one.includes('engine.mac-only'))).toStrictEqual([]);
        expect(unsaid).toMatch(/engine\.mac-only|confirm/u);
        const [, listed] = await on.run('machines', 'list');
        expect(listed).toContain('lab');
    });

    test('a protected machine is neither changed nor deleted by another', async () => {
        // Given - dev is protected, and lab may manage
        const on = await scoped(manages + guards, [
            { by: lab.creation, name: 'dev', running: false },
            { name: 'lab', running: false },
        ]);
        await applied(on);
        const gave = await gives(on, 'lab', manages);
        const { calls } = asking(on, lab);

        // When - lab asks
        const answers = [
            await calls('machines.edit', { cpus: '2', machine: 'dev' }),
            await calls('machines.delete', { name: 'dev' }),
        ];

        // Then - each is refused for the protection
        expect(gave).toBe(0);
        expect(answers.filter((one) => !one.includes('engine.protected'))).toStrictEqual([]);
    });

    test('no call of an extension answers a machine, whatever its scope', async () => {
        // Given - dev may manage, and an extension that is on gives calls
        const on = await scoped(manages, pair, { extensions: [example()] });
        await applied(on);
        const { calls } = asking(on);
        const given = on.calls
            .map((one) => one.meta().name)
            .filter((name) => name.startsWith('example.'));

        // When - dev asks each
        const answers = await Promise.all(given.map(async (one) => await calls(one)));

        // Then - each is the Mac's alone
        expect(given.length).toBeGreaterThan(0);
        expect(answers.filter((one) => !one.includes('engine.mac-only'))).toStrictEqual([]);
    });

    test('a call whose declaration says nothing of machines is refused to them, and the owner keeps it', async () => {
        // Given - dev may manage, and a call nobody thought of
        const on = await scoped(manages, pair);
        await applied(on);
        const { named: handler, through } = asking(on);
        const { scope: _scope, ...meta } = handler('machines.list').meta();
        const added: Handler = {
            invoke: async () => await Promise.resolve({ machines: [] }),
            meta: () => meta,
        };

        // When - dev asks it, then the owner
        const refused = await through(added, {});
        const answered = await on.core.gated(added, () => undefined).invoke(background(), '{}');

        // Then - only the owner is answered
        expect(refused).toContain('engine.mac-only');
        expect(answered).toStrictEqual({ machines: [] });
    });
});
