import type { PageRead } from '@spwn/core/extension/display';
import { describe, expect, test } from 'vitest';

import type {
    Granted,
    Granting,
    Permission,
    Reached,
} from '../../../../application/gateway/shell.ts';
import { REACHED } from '../../shell/macos.ts';
import { framed } from '../framed.ts';
import {
    actions,
    apple,
    askedOf,
    asking,
    badge,
    NONE,
    permitting,
    readSettled,
    says,
    TRY,
    unknown,
} from './framed.fixtures.ts';

function only(permission: Permission, state: Granting): Granted {
    return { ...NONE, [permission]: state };
}

// value: what the try of Local Network answers, as the process says it (`native/src/reach.rs`), and what the window
// value: reads when nothing it knows came back.
const TRIES: readonly Reached[] = [...REACHED, 'unread'];

// value: the steps of the Guide whose permission macOS gives a read of, by the permission each reads.
const STEPS: readonly (readonly [step: string, permission: Permission])[] = [
    ['around/guide', 'login'],
    ['around/guide/notifications', 'notifications'],
];

async function step(page: string, permission: Permission, state: Granting): Promise<PageRead> {
    const engine = framed(
        asking().engine,
        { app: 'Spwn', mac: apple },
        unknown,
        permitting(only(permission, state)).permitted,
    );
    return await readSettled(engine, page);
}

// value: a page drawn once Local Network was tried, when a try is given, over a shell that read `read`.
async function afterTry(page: string, read: Granted, tried?: Reached): Promise<PageRead> {
    const shell = permitting(read, tried === undefined ? [] : [tried]);
    const engine = framed(asking().engine, { app: 'Spwn', mac: apple }, unknown, shell.permitted);
    if (tried !== undefined) {
        await engine.act(TRY);
    }
    return await readSettled(engine, page);
}

async function row(permission: string, read: Granted, tried?: Reached): Promise<unknown[]> {
    const answer = await afterTry('around/settings', read, tried);
    const table =
        answer.state === 'read'
            ? answer.document.blocks.find((block) => block.kind === 'table')
            : undefined;
    const rows = table?.kind === 'table' ? table.rows : [];
    return [...(rows.find((cells) => JSON.stringify(cells[0]).includes(permission)) ?? [])];
}

describe('granted', () => {
    test.each(STEPS)(
        'the step %s reads its permission first, and one already granted is drawn done with no Ask',
        async (page, permission) => {
            // Given - the permission granted, as macOS keeps a grant to an earlier build of the bundle id
            const answer = await step(page, permission, 'granted');

            // Then - it says granted, in the tone of a step done, with no Ask, only the way on
            expect(badge(answer)).toStrictEqual({ text: 'Granted', tone: 'ok' });
            expect(askedOf(answer)).toBe('none');
            expect(actions(answer)[0]).toMatchObject({ kind: 'open', weight: 'primary' });
        },
    );

    test.each(STEPS)(
        'the step %s read as denied says so, and offers no Ask macOS would not show',
        async (page, permission) => {
            // Given - the permission of the step turned off in System Settings
            const answer = await step(page, permission, 'denied');

            // Then - it says denied, and where to grant it, with no Ask
            expect(badge(answer)).toStrictEqual({ text: 'Denied', tone: 'bad' });
            expect(askedOf(answer)).toBe('none');
            expect(JSON.stringify(answer)).toContain('System Settings');
        },
    );

    test.each([
        ['around/guide', 'login', 'none'],
        ['around/guide/notifications', 'notifications', 'open'],
    ] as const)(
        'the step %s read as not asked says so, and its Ask is open only where this window can ask',
        async (page, permission, ask) => {
            // Given - the permission of the step never asked
            const answer = await step(page, permission, 'not-asked');

            // Then - it says not asked; its Ask is open, or is not drawn
            expect(badge(answer)).toStrictEqual({ text: 'Not asked', tone: 'plain' });
            expect(askedOf(answer)).toBe(ask);
        },
    );

    test('a step whose read has not answered says Not read, then is drawn again once it answered', async () => {
        // Given - Notifications read as granted, the step drawn before the read answered
        const shell = permitting(only('notifications', 'granted'));
        const engine = framed(
            asking().engine,
            { app: 'Spwn', mac: apple },
            unknown,
            shell.permitted,
        );
        const drawings: PageRead[] = [];
        engine.read('around/guide/notifications', {}, (answer) => {
            drawings.push(answer);
        });
        await Promise.resolve();

        // Then - first not read, then granted
        expect(drawings.map((drawing) => badge(drawing))).toStrictEqual([
            { text: 'Not read', tone: 'plain' },
            { text: 'Granted', tone: 'ok' },
        ]);
    });

    test('ready follows what the try of Local Network found, and says Spwn ready only once it is allowed', async () => {
        // Given - every permission granted, then Ready read before any try and after each outcome of one
        const granted: Granted = {
            login: 'granted',
            notifications: 'granted',
            'touch-id': 'granted',
        };
        const drawn = await Promise.all(
            [undefined, ...TRIES].map(
                async (tried) => await afterTry('around/guide/ready', granted, tried),
            ),
        );

        // Then - not tried, all granted, one missing, not tried, not read
        expect(drawn.map((one) => badge(one))).toStrictEqual([
            { text: 'Not tried', tone: 'plain' },
            { text: 'All granted', tone: 'ok' },
            { text: '1 missing', tone: 'warn' },
            { text: 'Not tried yet', tone: 'plain' },
            { text: 'Not read', tone: 'plain' },
        ]);
        expect(says(drawn[2] ?? { state: 'loading' })).toBe(
            'Spwn runs. One permission is still missing: Local Network.',
        );
    });

    test('allow for Notifications on the engine path has macOS ask through the shell, never the engine', async () => {
        // Given - the engine path, its notifications not asked
        const said = asking();
        const shell = permitting(NONE);
        const engine = framed(said.engine, { app: 'Spwn', mac: apple }, unknown, shell.permitted);

        // When - Allow for Notifications is pressed
        const outcome = await engine.act({ ...TRY, target: 'Notifications' });

        // Then - the shell asked once, and the call is done in the window's words
        expect(shell.allowed()).toBe(1);
        expect(outcome).toStrictEqual({
            says: 'macOS asks you now whether Spwn may post notifications',
            state: 'done',
        });
    });

    test.each([
        ['Open at login', 'login'],
        ['Notifications', 'notifications'],
        ['Touch ID', 'touch-id'],
    ] as const)('settings draws %s as it was read, in each state', async (name, permission) => {
        // Given - Settings, the permission read in each state
        const states = await Promise.all(
            (['granted', 'denied', 'not-asked', 'unread'] as const).map(
                async (state) => await row(name, only(permission, state)),
            ),
        );

        // Then - each row says its state in its tone
        expect(states.map((cells) => cells[3])).toStrictEqual([
            { kind: 'badge', text: 'Granted', tone: 'ok' },
            { kind: 'badge', text: 'Denied', tone: 'bad' },
            { kind: 'badge', text: 'Not asked', tone: 'plain' },
            { kind: 'badge', text: 'Not read', tone: 'plain' },
        ]);
    });

    test('settings says Touch ID is not on this Mac where it has no sensor, never denied', async () => {
        // Given - Touch ID read on a Mac without its sensor
        const cells = await row('Touch ID', only('touch-id', 'unavailable'));

        // Then - its row says so, in no tone of a fault
        expect(cells[3]).toStrictEqual({ kind: 'badge', text: 'Not on this Mac', tone: 'plain' });
    });

    test('settings draws Local Network as each try found it, with the pane only where macOS dropped it', async () => {
        // Given - Settings before any try, then after each outcome
        const drawn = await Promise.all(
            [undefined, ...TRIES].map(async (tried) => await row('Local Network', NONE, tried)),
        );

        // Then - each says what the try found; Ask where it can try, the pane where macOS dropped it, nothing once allowed
        expect(drawn.map((cells) => [cells[3], JSON.stringify(cells[4])])).toStrictEqual([
            [
                { kind: 'badge', text: 'Not tried', tone: 'plain' },
                expect.stringContaining('"Check"'),
            ],
            [{ kind: 'badge', text: 'Allowed', tone: 'ok' }, expect.not.stringContaining('call')],
            [
                { kind: 'badge', text: 'Not allowed', tone: 'bad' },
                expect.stringContaining('"Open System Settings"'),
            ],
            [
                { kind: 'badge', text: 'Not tried yet', tone: 'plain' },
                expect.stringContaining('"Check again"'),
            ],
            [
                { kind: 'badge', text: 'Not read', tone: 'plain' },
                expect.stringContaining('"Check again"'),
            ],
        ]);
        expect(drawn.map((cells) => JSON.stringify(cells[4]))).not.toContainEqual(
            expect.stringContaining('"Ask"'),
        );
    });

    test('settings on a shell that reads no permission still says they are not read', async () => {
        // Given - a shell whose read answers nothing
        const engine = framed(
            asking().engine,
            { app: 'Spwn', mac: apple },
            unknown,
            permitting(undefined).permitted,
        );

        // Then - Permissions names the command that reads them
        expect(JSON.stringify(await readSettled(engine, 'around/settings'))).toContain(
            'The command spwn permissions list reads them.',
        );
    });
});
