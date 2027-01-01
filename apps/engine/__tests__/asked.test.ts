import { compose } from '@spwn/core/engine/engine';
import { completionOf } from '@spwn/core/engine/engine/contract/completion';
import { realKernel } from '@spwn/core/engine/system';
import { bind } from '@spwn/core/kernel/call/call';
import { callingAs } from '@spwn/core/kernel/call/caller';
import type { Needed } from '@spwn/core/kernel/call/opened';
import { given } from '@spwn/core/kernel/confirmation/confirmation';
import { background } from '@spwn/core/kernel/confirmation/context';
import { from } from '@spwn/core/kernel/failure/mode';

import { closed, operationsCalls } from '../asked.ts';
import { declared } from '../declared.ts';
import { guarded, One } from '../guarded.ts';
import { handed } from '../opening.ts';
import { Operations } from '../operations.ts';
import { kept } from './support/ground.ts';
import { asker, fieldOf, found, reading } from './support/lasting.ts';
import { act, settled } from './support/specimens.ts';
import { engine, fetching, making, open } from './support/staged.ts';

const kernel = realKernel((code) => {
    throw new Error('the process was asked to end', { cause: code });
});

const nothing = async (): Promise<never> =>
    await Promise.reject(new Error('the proof asks nothing'));

// value: every call some scope opens, by the least scope that does and every input it takes. A call that is not here is
// the Mac's alone, so one added to the program is opened to a machine only by writing it here too; and an input added to
// an open call is judged first: what it names, what of the Mac it reaches, whether a machine may say it.
const table: Readonly<Record<string, [Needed, ...string[]]>> = {
    'engine.completion': ['machines:view', 'shell'],
    'engine.status': ['machines:view'],
    'images.list': ['machines:manage'],
    'machines.cp': ['machines:use', 'destination', 'overwrite', 'source'],
    'machines.create': [
        'machines:manage',
        'cpus',
        'disk',
        'ephemeral',
        'from',
        'image',
        'memory',
        'mount',
        'name',
        'network',
        'press',
        'preview',
    ],
    'machines.delete': ['machines:manage', 'name', 'seen'],
    'machines.edit': ['machines:manage', 'cpus', 'disk', 'machine', 'memory', 'name'],
    'machines.exec': ['machines:use', 'command', 'machine'],
    'machines.list': ['machines:view'],
    'machines.logs': ['machines:use', 'lines', 'machine'],
    'machines.restart': ['machines:use', 'machine'],
    'machines.show': ['machines:view', 'name'],
    'machines.ssh': ['machines:use', 'machine'],
    'machines.start': ['machines:use', 'anyway', 'name', 'wait'],
    'machines.stop': ['machines:use', 'machine'],
    'machines.watch': ['machines:view'],
    'operations.cancel': ['machines:use', 'id'],
    'operations.follow': ['machines:use', 'id'],
    'operations.list': ['machines:use'],
    'operations.watch': ['machines:use'],
};

describe('asked', () => {
    test('each call of the program says what a machine needs, and only the table opens one', () => {
        // Given - every call of the program, the operations of its engine and the one the command line answers
        const all = [
            ...declared(kernel),
            ...operationsCalls(new Operations({ now: () => 1 })),
            bind(completionOf, nothing),
        ].map((handler) => handler.meta());

        // When - each is read for what it says of machines
        const silent = all.filter((meta) => meta.scope === undefined).map((meta) => meta.name);
        const opened = Object.fromEntries(
            all.flatMap(({ inputs, name, scope }) =>
                typeof scope === 'object'
                    ? [[name, [scope.needs, ...inputs.map((one) => one.name).toSorted()]]]
                    : [],
            ),
        );

        // Then - none is silent, and what is open is the table
        expect(silent).toStrictEqual([]);
        expect(opened).toStrictEqual(table);
        expect(all.length).toBeGreaterThan(Object.keys(table).length);
    });

    test('an engine handed no gate answers its owner and refuses every machine', async () => {
        // Given - the list of the operations, behind no gate
        const list = found(operationsCalls(new Operations({ now: () => 1 })), 'operations.list');
        const asked = closed(list, () => undefined);
        const dev = callingAs(background(), { creation: 'dev@20261130T000000Z', id: 'dev' });

        // Then - only the owner is answered
        await expect(asked.invoke(background(), '{}')).resolves.toStrictEqual({ operations: [] });
        await expect(asked.invoke(dev, '{}')).rejects.toThrow('engine.mac-only');
    });

    test('the calls an engine serves stand behind the gate its core hands, or refuse every machine', async () => {
        // Given - an act of the engine, served with no gate, then with the one of a core
        const ran: string[] = [];
        const stop = act('stop', async () => {
            ran.push('stop');
            return await Promise.resolve({});
        });
        const log = { log: kept(), now: () => 0 };
        const core = compose({ started: { pid: 1, since: '', socket: '' } });
        const judged: string[] = [];
        const gated: typeof core.gated = (handler, tell) => {
            judged.push(handler.meta().name);
            return core.gated(handler, tell);
        };
        const dev = { creation: 'dev@20261130T000000Z', id: 'dev' };
        const asked = given(callingAs(background(), dev));

        // When - a machine asks each
        const [bare] = guarded(new One(), background(), { ...log, calls: [stop] });
        const [served] = guarded(new One(), background(), {
            ...log,
            ...handed({ ...core, gated }),
            calls: [stop],
        });
        const answers = [
            await settled(bare?.invoke(asked, '{}')),
            await settled(served?.invoke(asked, '{}')),
        ].map(String);

        // Then - neither ran, and the core's gate judged the second
        expect(
            answers.filter((one) => !/engine\.(?:mac-only|unknown-asker)/u.test(one)),
        ).toStrictEqual([]);
        expect([ran, judged]).toStrictEqual([[], ['specimen.stop']]);
    });

    test('a make a machine asks from an absent image fetches nothing, and is refused', async () => {
        // Given - macos absent, and a gate that lets dev in
        const runs: string[] = [];
        const ran: string[] = [];
        const registry = new Operations({ now: () => 0 });
        const calls = engine(
            [fetching(open, runs), making({ claim: open, make: open }, ran)],
            registry,
            background(),
            { gated: (handler) => handler },
        );
        const dev = { creation: 'dev@20261130T000000Z', id: 'dev' };

        // When - dev asks for a machine made from it
        const create = found(calls, 'machines.create');
        const asked = callingAs(asker([], reading), dev);
        const made = await settled(create.invoke(asked, '{"name":"lab","image":"macos"}'));

        // Then - it is the owner's to fetch
        expect(from(from(made).unwrap()).mode.code).toBe('engine.mac-only');
        expect([runs, ran]).toStrictEqual([[], ['claim lab']]);
    });

    test('an operation holds the creation that asked for it, and none when its owner did', async () => {
        // Given - a make, behind a gate that lets dev in
        const make = making({ claim: open, make: open }, []);
        const registry = new Operations({ now: () => 7 });
        const calls = engine([make], registry, background(), { gated: (handler) => handler });
        const create = found(calls, 'machines.create');
        const lines: unknown[] = [];
        const dev = { creation: 'dev@20261130T000000Z', id: 'dev' };

        // When - dev asks it, then the owner
        await create.invoke(callingAs(asker(lines, reading), dev), '{"name":"lab"}');
        const first = lines.length;
        await create.invoke(asker(lines, reading), '{"name":"web"}');

        // Then - the registry says who asked each
        const asked = [lines[0], lines[first]].map((line) => registry.asker(fieldOf(line, 'id')));
        expect(asked).toStrictEqual([dev.creation, undefined]);
    });

    test('a machine finds the operations it began, and no other', async () => {
        // Given - an operation of dev and one of the owner, both told of since
        const registry = new Operations({ now: () => 1 });
        const target = { kind: 'machine', name: 'lab' };
        const begun = { call: 'machines.start', cancel: () => undefined, target };
        const dev = { creation: 'dev@20261130T000000Z', id: 'dev' };
        const own = registry.begun({ ...begun, id: registry.reserved(dev.creation) }).id;
        const { id: other } = registry.begun(begun);
        const calls = operationsCalls(registry);
        const asked = given(callingAs(background(), dev));
        const list = found(calls, 'operations.list');

        // When - dev lists them, and asks for the other by its id
        const seen = await list.invoke(asked, '{}');
        const all = await list.invoke(background(), '{}');
        const refused = await Promise.all(
            ['operations.follow', 'operations.cancel'].map(
                async (name) =>
                    await settled(found(calls, name).invoke(asked, JSON.stringify({ id: other }))),
            ),
        );

        // Then - it has its own alone, the owner both, and the other is one nobody knows
        expect(seen).toMatchObject({ operations: [{ id: own }] });
        expect(all).toMatchObject({ operations: [{ id: own }, { id: other }] });
        expect(
            refused.map(String).filter((one) => !one.includes('engine.no-operation')),
        ).toStrictEqual([]);
    });
});
