import { of } from '../../../../../kernel/channel/channel.ts';
import { calls, guards } from '../../../composition.ts';

const started = { pid: 0, since: '', socket: '' };

describe('composed', () => {
    test('the engine declares its own status and the calls of each brick it composes, and no other', () => {
        // Given - the calls of the engine as the shipped engine and the differential read them
        const names = calls(started).map((handler) => handler.meta().name);

        // Then - the status, the memory, the devices, the vault, the needs, the tree and the pages, the permissions
        expect(names.toSorted()).toStrictEqual([
            'devices.forget',
            'devices.list',
            'devices.pair',
            'devices.show',
            'engine.status',
            'memory.dump',
            'memory.reset',
            'navigation.read',
            'needs.clear',
            'needs.fix',
            'needs.list',
            'needs.show',
            'pages.list',
            'pages.read',
            'permissions.ask',
            'permissions.list',
            'vault.add',
            'vault.grant',
            'vault.list',
            'vault.remove',
            'vault.revoke',
        ]);
    });

    test('every document the composed program declares holds a name of its own, whichever brick declares it', () => {
        // Given - every call of the engine, as if each crossed a link
        const described = (): number =>
            of(
                calls(started).map((handler) => ({ ...handler.meta(), far: true })),
                guards,
            ).length;

        // Then - no two bricks declare a document of one name: the program composes
        expect(described).not.toThrow();
    });

    test('the channels of security are the four the link guards', () => {
        // Then - the guards of the engine, sorted
        expect(guards).toStrictEqual(['device', 'grants', 'permissions', 'vault']);
    });
});
