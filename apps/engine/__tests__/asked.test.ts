import { completionOf } from '@spwn/core/engine/engine/contract/completion';
import { realKernel } from '@spwn/core/engine/system';
import { bind } from '@spwn/core/kernel/call/call';
import { callingAs } from '@spwn/core/kernel/call/caller';
import type { Needed } from '@spwn/core/kernel/call/opened';
import { given } from '@spwn/core/kernel/confirmation/confirmation';
import { background } from '@spwn/core/kernel/confirmation/context';

import { closed, operationsCalls } from '../asked.ts';
import { declared } from '../declared.ts';
import { Operations } from '../operations.ts';
import { found } from './support/lasting.ts';
import { settled } from './support/specimens.ts';

const kernel = realKernel((code) => {
    throw new Error('the process was asked to end', { cause: code });
});

const nothing = async (): Promise<never> =>
    await Promise.reject(new Error('the proof asks nothing'));

// value: every call some scope opens, by the least scope that does. A call that is not here is the Mac's alone, so one
// added to the program is opened to a machine only by writing it here too.
const table: Readonly<Record<string, Needed>> = {
    'engine.completion': 'machines:view',
    'engine.status': 'machines:view',
    'images.list': 'machines:manage',
    'machines.cp': 'machines:use',
    'machines.create': 'machines:manage',
    'machines.delete': 'machines:manage',
    'machines.edit': 'machines:manage',
    'machines.exec': 'machines:use',
    'machines.list': 'machines:view',
    'machines.logs': 'machines:use',
    'machines.restart': 'machines:use',
    'machines.show': 'machines:view',
    'machines.ssh': 'machines:use',
    'machines.start': 'machines:use',
    'machines.stop': 'machines:use',
    'machines.watch': 'machines:view',
    'operations.cancel': 'machines:use',
    'operations.follow': 'machines:use',
    'operations.list': 'machines:use',
    'operations.watch': 'machines:use',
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
            all.flatMap(({ name, scope }) =>
                typeof scope === 'object' ? [[name, scope.needs]] : [],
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
