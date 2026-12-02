import { of } from '../../../../../kernel/channel/channel.ts';
import { calls, guards } from '../../../composition.ts';

const started = { pid: 0, since: '', socket: '' };

// value: how many channels the calls describe; a wire that names one document twice throws.
function described(crossing: Parameters<typeof of>[0]): number {
    return of(crossing, guards).length;
}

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
        const crossing = calls(started).map((handler) => ({ ...handler.meta(), far: true }));

        // Then - no two bricks declare a document of one name: the program composes
        expect(described(crossing)).toBeGreaterThan(0);
    });

    test('the channels of security are the four the link guards', () => {
        // Given - the guards the engine hands the description of its channels
        const handed = [...guards];

        // Then - the four of security, sorted
        expect(handed).toStrictEqual(['device', 'grants', 'permissions', 'vault']);
    });
});
