import { join } from 'node:path';

import { asked } from '../../../__tests__/__setup__/ground.ts';
import { answers, endedWithin, opened, placed, soon, unmade } from '../__setup__/homes.ts';

afterAll(async () => {
    await unmade();
});

// value: the roots of the system at their defaults under a home, where another program keeps its tree.
function defaults(home: string): Readonly<Record<string, string>> {
    return {
        XDG_CACHE_HOME: join(home, '.cache'),
        XDG_CONFIG_HOME: join(home, '.config'),
        XDG_DATA_HOME: join(home, '.local', 'share'),
        XDG_STATE_HOME: join(home, '.local', 'state'),
    };
}

// value: each permission a list answered, by its name, with the word of its state.
function states(line: string): Readonly<Record<string, string>> {
    const body = JSON.parse(line) as {
        answer: { permissions: readonly { name: string; state: string }[] };
    };
    return Object.fromEntries(body.answer.permissions.map((row) => [row.name, row.state]));
}

describe('permissions', () => {
    // invariant: the engine as composed reads what a window told it from the one list of permissions every reader asks:
    // a tell sent over the socket is what `permissions.list` answers next, a tell that follows replaces it whole, and
    // the needs read beside it are still answered (plan amendment 195 (b), GUIDE-FIX-C finding 1).
    test('a tell sent to the composed engine is what the next list of permissions reads, and the needs are still answered', async () => {
        // Given - an engine open on a home of its own, that heard nothing
        const place = placed();
        const engine = opened(place.home, defaults(place.home));
        const opening = await soon(async () => await answers(place.socket));
        const before = states(
            await asked(place.socket, '{"call":"permissions.list","input":{}}'),
        );

        // When - the window tells two permissions, the list is read, then it tells one only, and the needs are listed
        const told = await asked(
            place.socket,
            '{"call":"permissions.tell","input":{"login":"granted","touch-id":"missing"}}',
        );
        const after = states(await asked(place.socket, '{"call":"permissions.list","input":{}}'));
        await asked(place.socket, '{"call":"permissions.tell","input":{"notifications":"not-asked"}}');
        const again = states(await asked(place.socket, '{"call":"permissions.list","input":{}}'));
        const needs = await asked(place.socket, '{"call":"needs.list","input":{}}');
        await engine.stdin.end();
        const ended = await endedWithin(engine);

        // Then - the list read nothing at first, each tell answered as the list reads, and the needs answered
        expect(opening).toBe(true);
        expect(before).toStrictEqual({
            'Local Network': 'not-read',
            Notifications: 'not-read',
            'Open at login': 'not-read',
            'Touch ID': 'not-read',
        });
        expect(states(told)).toStrictEqual(after);
        expect(after).toStrictEqual({
            'Local Network': 'not-read',
            Notifications: 'not-read',
            'Open at login': 'granted',
            'Touch ID': 'missing',
        });
        expect(again).toStrictEqual({
            'Local Network': 'not-read',
            Notifications: 'not-asked',
            'Open at login': 'not-read',
            'Touch ID': 'not-read',
        });
        expect(needs.startsWith('{"answer":')).toBe(true);
        expect(ended).toBe(0);
    }, 60_000);
});
