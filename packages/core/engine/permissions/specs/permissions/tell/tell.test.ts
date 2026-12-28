import { mac, rows, run, states } from '../../../__tests__/permissions/mac.ts';
import { words } from '../../../__tests__/permissions/runner.adapter.ts';
import { compose } from '../../../composition.ts';

describe('tell', () => {
    test('what the window tells is what the list reads, Local Network still read by no one', async () => {
        // Given - the engine's permissions, a window that read three permissions macOS says only to it
        const door = mac(0);
        const calls = compose(door);

        // When - the window tells them, then the permissions are listed
        const [told, answered] = await run(
            calls,
            'permissions',
            'tell',
            '--login',
            'granted',
            '--notifications',
            'not-asked',
            '--touch-id',
            'missing',
        );
        const [, listed] = await run(calls, 'permissions', 'list');

        // Then - the tell answers the list, which says each as told, Local Network not read, and nothing ran
        expect(told).toBe(0);
        expect(states(listed)).toStrictEqual({
            'Local Network': 'not-read',
            Notifications: 'not-asked',
            'Open at login': 'granted',
            'Touch ID': 'missing',
        });
        expect(answered).toBe(listed);
        expect(rows(listed).find((row) => row.name === 'Notifications')?.ask).toBe('Ask');
        expect(words(door.asked)).toStrictEqual([]);
    });

    // invariant: Local Network, which macOS says to no process before it asks, is what the window's last ask of it
    // found once the window tells it, and the reason no one reads it until then.
    test('a tell names Local Network as the last ask of the window found it, and the list reads it so', async () => {
        // Given - the engine's permissions, a window whose last ask of Local Network went through
        const door = mac(0);
        const calls = compose(door);

        // When - the window tells it with the others, then the permissions are listed
        const [told] = await run(
            calls,
            'permissions',
            'tell',
            '--local-network',
            'granted',
            '--login',
            'granted',
        );
        const [, listed] = await run(calls, 'permissions', 'list');

        // Then - Local Network reads granted, with no reason and no button, and nothing ran
        expect(told).toBe(0);
        expect(states(listed)['Local Network']).toBe('granted');
        const row = rows(listed).find((one) => one.name === 'Local Network');
        expect([row?.unread, row?.ask]).toStrictEqual(['', '']);
        expect(words(door.asked)).toStrictEqual([]);
    });

    test('each tell replaces the last whole, and a word that is no state reads not read, never granted', async () => {
        // Given - a window that told every permission granted
        const calls = compose(mac(0));
        await run(
            calls,
            'permissions',
            'tell',
            '--login',
            'granted',
            '--notifications',
            'granted',
            '--touch-id',
            'granted',
        );

        // When - it tells again, one permission in no word of the four and the others left out
        await run(calls, 'permissions', 'tell', '--notifications', 'yes');
        const [, listed] = await run(calls, 'permissions', 'list');

        // Then - nothing of the first tell is kept, and the unknown word is not read
        expect(states(listed)).toStrictEqual({
            'Local Network': 'not-read',
            Notifications: 'not-read',
            'Open at login': 'not-read',
            'Touch ID': 'not-read',
        });
    });

    test('a tell is held by the engine that heard it alone: another engine composed hears nothing of it', async () => {
        // Given - two engines, the first told Open at login granted
        const first = compose(mac(0));
        const second = compose(mac(0));
        await run(first, 'permissions', 'tell', '--login', 'granted');

        // When - both list
        const [, one] = await run(first, 'permissions', 'list');
        const [, other] = await run(second, 'permissions', 'list');

        // Then - only the engine told reads it
        expect([states(one)['Open at login'], states(other)['Open at login']]).toStrictEqual([
            'granted',
            'not-read',
        ]);
    });
});
