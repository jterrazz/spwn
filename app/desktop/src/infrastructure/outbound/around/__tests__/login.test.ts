import type { Action, PageRead } from '@spwn/core/extension/display';
import { describe, expect, test } from 'vitest';

import type { Granted, Granting, Switched } from '../../../../application/gateway/shell.ts';
import { switchedOf } from '../../shell/macos.ts';
import { framed } from '../framed.ts';
import type { Permitted } from '../framed.ts';
import {
    actions,
    asking,
    NONE,
    permitting,
    pressing,
    readSettled,
    unknown,
} from './framed.fixtures.ts';

// value: a shell of macOS whose login item answers each press with the next of `answers`, every press counted.
function switching(
    said: Granted,
    answers: readonly Switched[],
    tries: Parameters<typeof permitting>[1] = [],
): { readonly pressed: boolean[]; readonly permitted: Permitted } {
    const pressed: boolean[] = [];
    const base = permitting(said, tries).permitted;
    return {
        permitted: {
            ...base,
            login: async (on) => {
                const answer = answers[pressed.length] ?? {
                    state: 'refused',
                    why: 'no answer left',
                };
                pressed.push(on);
                return await Promise.resolve(answer);
            },
        },
        pressed,
    };
}

function loginRow(answer: PageRead): readonly unknown[] {
    const table =
        answer.state === 'read'
            ? answer.document.blocks.find((block) => block.kind === 'table')
            : undefined;
    const row =
        table?.kind === 'table'
            ? table.rows.find((cells) => JSON.stringify(cells[0]).includes('Open at login'))
            : undefined;
    return row ?? [];
}

function pressedOf(cells: readonly unknown[]): Action | undefined {
    const last = cells.at(-1);
    return typeof last === 'object' && last !== null && Reflect.get(last, 'kind') === 'action'
        ? (Reflect.get(last, 'action') as Action)
        : undefined;
}

function labels(answer: PageRead): string[] {
    return actions(answer).map((action) => action.label);
}

function logged(login: Granting): Granted {
    return { ...NONE, login };
}

describe('open at login', () => {
    test('Settings offers Turn on for a login item not registered and Turn off for one registered', async () => {
        // Given - Settings over a login item not registered, then one registered
        const off = framed(asking().engine, undefined, unknown, switching(NONE, []).permitted);
        const on = framed(
            asking().engine,
            undefined,
            unknown,
            switching(logged('granted'), []).permitted,
        );

        // When - each is read once the shell answered
        const offRow = loginRow(await readSettled(off, 'around/settings'));
        const onRow = loginRow(await readSettled(on, 'around/settings'));

        // Then - the switch's press turns it on, or off, and names the login item
        expect(pressedOf(offRow)).toMatchObject({
            arguments: { login: 'on' },
            call: 'permissions.ask',
            label: 'Turn on',
            target: 'Open at login',
        });
        expect(pressedOf(onRow)).toMatchObject({
            arguments: { login: 'off' },
            label: 'Turn off',
            target: 'Open at login',
        });
    });

    test('Settings offers no switch for a login item macOS holds for approval or that is not on this Mac', async () => {
        // Given - a login item held for approval, and one this build has not
        const held = framed(
            asking().engine,
            undefined,
            unknown,
            switching(logged('denied'), []).permitted,
        );
        const none = framed(
            asking().engine,
            undefined,
            unknown,
            switching(logged('unavailable'), []).permitted,
        );

        // When - each is read
        const heldRow = loginRow(await readSettled(held, 'around/settings'));
        const noneRow = loginRow(await readSettled(none, 'around/settings'));

        // Then - no press: System Settings holds the approval, and nothing can be switched where there is no item
        expect(pressedOf(heldRow)).toBeUndefined();
        expect(pressedOf(noneRow)).toBeUndefined();
    });

    test('the Guide’s step proposes Turn on first, and goes on by Next once it is on', async () => {
        // Given - the Guide's step Open at login over a login item not registered, then one registered
        const off = framed(asking().engine, undefined, unknown, switching(NONE, []).permitted);
        const on = framed(
            asking().engine,
            undefined,
            unknown,
            switching(logged('granted'), []).permitted,
        );

        // When - each is read
        const offStep = await readSettled(off, 'around/guide');
        const onStep = await readSettled(on, 'around/guide');

        // Then - Turn on is the primary press, on by default, Skip beside it; once on, Next
        expect(labels(offStep)).toEqual(['Turn on', 'Skip']);
        expect(actions(offStep)[0]).toMatchObject({
            arguments: { login: 'on' },
            weight: 'primary',
        });
        expect(labels(onStep)).toEqual(['Next', 'Skip']);
    });

    test('the Guide’s end proposes Open at login again while it is off, and not once it is on', async () => {
        // Given - Ready with Local Network allowed, the login item off, then on
        const off = framed(
            asking().engine,
            undefined,
            unknown,
            switching(NONE, [], ['allowed']).permitted,
        );
        const on = framed(
            asking().engine,
            undefined,
            unknown,
            switching(logged('granted'), [], ['allowed']).permitted,
        );
        await off.act(pressing(actions(await readSettled(off, 'around/guide/local-network'))[0]));
        await on.act(pressing(actions(await readSettled(on, 'around/guide/local-network'))[0]));

        // When - Ready is read
        const offReady = await readSettled(off, 'around/guide/ready');
        const onReady = await readSettled(on, 'around/guide/ready');

        // Then - the end of the walk offers Turn on Open at login beside Open Spwn while it is off
        expect(labels(offReady)).toEqual(['Open Spwn', 'Turn on Open at login', 'Open Permissions']);
        expect(actions(offReady)[1]).toMatchObject({
            arguments: { login: 'on' },
            target: 'Open at login',
        });
        expect(labels(onReady)).toEqual(['Open Spwn', 'Open Permissions']);
    });

    test('a press switches the login item through the shell and says what macOS then holds', async () => {
        // Given - a login item that turns on, one macOS holds for approval, and one that turns off
        const shell = switching(NONE, [
            { login: 'granted', state: 'switched' },
            { login: 'denied', state: 'switched' },
            { login: 'not-asked', state: 'switched' },
        ]);
        const engine = framed(asking().engine, undefined, unknown, shell.permitted);
        const turnOn = pressing(actions(await readSettled(engine, 'around/guide'))[0]);
        const turnOff = { ...turnOn, arguments: { login: 'off' } };

        // When - it is turned on twice, then off
        const outcomes = [
            await engine.act(turnOn),
            await engine.act(turnOn),
            await engine.act(turnOff),
        ];

        // Then - each press reached the shell, once, and says the state macOS read back
        expect(shell.pressed).toEqual([true, true, false]);
        expect(outcomes).toEqual([
            { says: 'Spwn opens when you log in, in the menu bar.', state: 'done' },
            {
                says: 'macOS holds it for your approval: System Settings → General → Login Items.',
                state: 'done',
            },
            { says: 'Spwn no longer opens when you log in.', state: 'done' },
        ]);
    });

    test('a refused press says macOS’s words, and a build with no login item says so', async () => {
        // Given - a register macOS refuses, then a build that has no login item
        const shell = switching(NONE, [
            { state: 'refused', why: 'SMAppServiceErrorDomain 1: Operation not permitted' },
            { login: 'unavailable', state: 'switched' },
        ]);
        const engine = framed(asking().engine, undefined, unknown, shell.permitted);
        const turnOn = pressing(actions(await readSettled(engine, 'around/guide'))[0]);

        // When - it is pressed twice
        const outcomes = [await engine.act(turnOn), await engine.act(turnOn)];

        // Then - refused in macOS's words, then refused as having nothing to switch
        expect(outcomes).toEqual([
            { state: 'refused', why: 'SMAppServiceErrorDomain 1: Operation not permitted' },
            { state: 'refused', why: 'This build of Spwn has no login item to switch.' },
        ]);
    });

    test('the process’s answer to a press is read in the words the window knows', () => {
        // Given - each word `login_show` answers, then a refusal and an answer of no shape

        // When - each is read
        const read = [
            switchedOf({ kind: 'shown' }),
            switchedOf({ kind: 'hidden' }),
            switchedOf({ kind: 'approval' }),
            switchedOf({ kind: 'unsupported' }),
            switchedOf({ kind: 'other' }),
            switchedOf(undefined),
        ];

        // Then - shown is granted, hidden not asked, approval denied, unsupported not on this Mac, the rest not read
        expect(read).toEqual([
            { login: 'granted', state: 'switched' },
            { login: 'not-asked', state: 'switched' },
            { login: 'denied', state: 'switched' },
            { login: 'unavailable', state: 'switched' },
            { login: 'unread', state: 'switched' },
            { login: 'unread', state: 'switched' },
        ]);
    });
});
