import { newMachine } from '@spwn/core/engine/extensiontest';
import type { Machine } from '@spwn/core/engine/extensiontest';
import { settled } from '@spwn/test/double';
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import {
    cleared,
    homedWith,
    laid,
    mac,
    npmHome,
    npmNow,
    npmSettled,
    sums,
    unsure,
} from '../../../__tests__/storage/homes.ts';
import { context } from '../../../__tests__/storage/said.ts';
import {
    alone,
    cachesHome,
    released,
    shellOf,
    unlocked,
} from '../../../__tests__/storage/shell.adapter.ts';
import { storage } from '../../../extension.ts';
import { markOf, movable } from '../../../internal/application/acts.ts';

function on(home: string, name = 'dev'): Machine {
    const one = newMachine(name, storage(), 'linux').on(shellOf(home, undefined, alone()));
    return name === mac ? one : one.hosted().homed(home);
}

// value: the code a line answered, none when it did what it was asked, and the mark it carried.
function said(line: string): readonly [code: string, seen: string] {
    const code = /"code":"(?<code>[^"]*)"/u.exec(line)?.groups?.code ?? '';
    const seen = /"seen":"(?<seen>[^"]*)"/u.exec(line)?.groups?.seen ?? '';
    return [code, seen];
}

async function freed(here: Machine, word: Readonly<Record<string, unknown>>): Promise<string> {
    return await here.served({ call: 'storage.free', input: { machine: 'dev' }, ...word });
}

async function moved(here: Machine, word: Readonly<Record<string, unknown>>): Promise<string> {
    return await here.served({
        call: 'storage.move',
        input: { machine: mac, plugin: 'npm' },
        ...word,
    });
}

afterEach(async () => {
    await released();
    unlocked();
});

describe('planned', () => {
    afterEach(settled);

    afterAll(cleared);

    test('a folder put at the place of a cache since the plan of a free is refused, and nothing goes', async () => {
        // Given - the plan of a free, then another folder at .cache
        const home = cachesHome();
        const here = on(home);
        const [, seen] = said(await freed(here, { planned: true }));
        renameSync(join(home, '.cache'), join(home, 'aside'));
        mkdirSync(join(home, '.cache'), { mode: 0o700 });
        writeFileSync(join(home, '.cache', 'new'), 'new');
        const before = sums(home);

        // When - the yes comes for the folders planned, then for those a new plan reads
        const [code] = said(await freed(here, { confirmed: true, seen }));
        const between = sums(home);
        const [, now] = said(await freed(here, { planned: true }));
        const [again] = said(await freed(here, { confirmed: true, seen: now }));

        // Then - the first empties none of them, the second does
        expect(seen).toMatch(/^[0-9a-f]{16}$/u);
        expect([code, between]).toStrictEqual(['confirmation.changed', before]);
        expect([again, existsSync(join(home, '.cache'))]).toStrictEqual(['', false]);
    });

    test('a cache that only holds more since the plan of a free is the one shown, and goes', async () => {
        // Given - the plan of a free, then a file more in .cache
        const home = cachesHome();
        const here = on(home);
        const [, seen] = said(await freed(here, { planned: true }));
        writeFileSync(join(home, '.cache', 'more'), 'more');

        // When - the yes comes for the folders planned
        const [code] = said(await freed(here, { confirmed: true, seen }));

        // Then - it is emptied
        expect([code, existsSync(join(home, '.cache'))]).toStrictEqual(['', false]);
    });

    test('settings that name another place since the plan of a move are refused, and no file moves', async () => {
        // Given - the plan of a move, then npm's settings changed to another place
        const home = laid(npmSettled(npmHome));
        const here = on(home, mac).homed(home);
        const [, seen] = said(await moved(here, { planned: true }));
        const settings = join(home, '.npmrc');
        const elsewhere = readFileSync(settings, 'utf8').replaceAll(npmNow, '.cache/elsewhere');
        writeFileSync(settings, elsewhere);
        const before = sums(home);

        // When - the name is typed for the place planned, then for the one a new plan reads
        const line = await moved(here, { seen, typed: 'npm' });
        const between = sums(home);
        const [, now] = said(await moved(here, { planned: true }));
        const [again] = said(await moved(here, { seen: now, typed: 'npm' }));

        // Then - the first moves nothing and says the place it has now, the second moves there
        expect(seen).toMatch(/^[0-9a-f]{16}$/u);
        expect([said(line)[0], between]).toStrictEqual(['confirmation.changed', before]);
        expect(line).toContain('to .cache/elsewhere now');
        expect([again, existsSync(join(home, '.cache/elsewhere/_logs/a.log'))]).toStrictEqual([
            '',
            true,
        ]);
    });

    test('settings that name another place since a move was asked with no plan are refused, and no file moves', async () => {
        // Given - a person at a terminal asked for the name of a move, then npm's settings changed to another place
        const home = laid(npmSettled(npmHome));
        const here = on(home, mac).homed(home);
        const question = await moved(here, { seen: 'asking' });
        const settings = join(home, '.npmrc');
        const elsewhere = readFileSync(settings, 'utf8').replaceAll(npmNow, '.cache/elsewhere');
        writeFileSync(settings, elsewhere);
        const before = sums(home);

        // When - the name is typed for the place asked about
        const [, seen] = said(question);
        const line = await moved(here, { seen, typed: 'npm' });

        // Then - the question said the place, nothing moved, and it says the place it has now
        expect(question).toContain(`Copy .npm to ${npmNow} in the home`);
        expect([said(line)[0], sums(home)]).toStrictEqual(['confirmation.changed', before]);
        expect(line).toContain('.cache/elsewhere');
    });

    test('a disk that does not tell a folder from another gives a free and a move no mark', async () => {
        // Given - a home whose disk does not say when a folder was made
        const here = await homedWith(storage(), laid(npmSettled(npmHome)), unsure);

        // When - what each plan would carry is read
        const freeing = await markOf(context, here, ['.npm']);
        const { seen, to } = await movable(context, here, { plugin: 'npm' });

        // Then - neither has one, and the place of the move is still said
        expect([freeing, seen, to]).toStrictEqual(['', '', npmNow]);
    });
});
