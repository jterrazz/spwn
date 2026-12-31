import { settled } from '@spwn/test/double';

import { ask } from '../__setup__/ask.ts';
import { released } from '../__setup__/machines.ts';
import {
    applied,
    file,
    gift,
    guards,
    kept,
    lay,
    looks,
    manages,
    notes,
    planned,
    says,
    scoped,
    seen,
    uses,
} from './__setup__/scoped.ts';

const dev = 'dev@20261130T000000Z';

afterEach(settled);

describe('scopes', () => {
    afterEach(released);

    test('a plan shows a scope first, in plain words, with its file, and an apply stores it', async () => {
        // Given - a file whose scope is written last
        const on = await scoped(`poem: hello\n${guards}${manages}`);

        // When - it is planned, applied, and planned again
        const first = await planned(on);
        const done = await applied(on);
        const again = await planned(on);

        // Then - the scope is the first line, it says it has no effect yet, and it is kept for this creation of dev
        expect(says(first)[0]).toBe(
            `${gift}, by ${file}; Spwn keeps it, without effect in this version`,
        );
        expect(says(first)[1]).toContain('dev is protected');
        expect([done[0], await kept(on)]).toStrictEqual([0, [[dev, ['machines:manage'], true]]]);
        expect(says(again)).toStrictEqual(['say hello']);
    });

    test('a scope an extended file gives names that file', async () => {
        // Given - a file that extends the one that holds the scope
        const on = await scoped('extends: machines/base.yaml\n');
        lay(on, manages, 'machines/base.yaml');

        // When - it is planned
        const read = await planned(on);

        // Then - the line names the file that gives it
        expect(says(read)[0]).toContain('machines/base.yaml');
    });

    test.each([
        ['no key', 'poem: hello\n'],
        ['an empty key', 'spwn: {}\npoem: hello\n'],
        ['the lowest scope', `${looks}poem: hello\n`],
    ])('%s means machines:view alone, and stores nothing', async (_, text) => {
        // Given - a file that gives nothing more
        const on = await scoped(text);

        // When - it is planned and applied
        const read = await planned(on);
        const [exit] = await applied(on);

        // Then - no line speaks of a scope
        expect([says(read), exit, await kept(on)]).toStrictEqual([['say hello'], 0, []]);
    });

    test('an unknown scope refuses the whole file and names the known ones', async () => {
        // Given - a scope nobody knows
        const on = await scoped('spwn:\n    scopes: [machines:everything]\npoem: hello\n');

        // When - it is validated, and planned
        const [exit, , said] = await on.run('machinefile', 'validate', '--on', 'dev', file);
        const [refused] = await on.run('machinefile', 'plan', '--on', 'dev', file);

        // Then - both refuse, and the three scopes are named
        expect([exit, refused]).toStrictEqual([2, 2]);
        expect(said).toContain('none of machines:manage, machines:use, machines:view');
    });

    test('a removed line withdraws the scope at the next ordinary apply', async () => {
        // Given - dev holds manage and is protected
        const on = await scoped(manages + guards);
        await applied(on);

        // When - both lines leave the file, which is planned and applied
        lay(on, 'poem: hello\n');
        const read = await planned(on);
        const [exit] = await applied(on);

        // Then - the withdrawal is said first, and nothing is kept
        expect(says(read)[0]).toContain('dev may only look at machines (it could create, change');
        expect(says(read)[1]).toContain('dev is no longer protected');
        expect([exit, await kept(on)]).toStrictEqual([0, []]);
    });

    test('a scope is withdrawn alone, on a stopped machine whose other keys cannot be planned', async () => {
        // Given - a stopped dev that was given manage alone
        const on = await scoped(`${manages}plugins: [git]\n`, [{ name: 'dev', running: false }]);
        const [given] = await applied(on, '--only', 'spwn');
        const held = await kept(on);

        // When - the line leaves, and only that key is applied
        lay(on, 'plugins: [git]\n');
        const [exit] = await applied(on, '--only', 'spwn');

        // Then - it was given, then withdrawn, and no guest was started
        expect([given, held, exit, await kept(on)]).toStrictEqual([
            0,
            [[dev, ['machines:manage'], false]],
            0,
            [],
        ]);
    });

    test('a half-failed apply gives nothing', async () => {
        // Given - a file whose other key fails
        const on = await scoped(`${manages}poem: fail\n`);

        // When - it is applied
        const [exit, , said] = await applied(on);

        // Then - the scope waited, and says so
        expect([exit, await kept(on)]).toStrictEqual([1, []]);
        expect(said).toContain('spwn: 1 step(s) not run, waiting on poem');
    });

    test('a half-failed apply still withdraws, and still protects', async () => {
        // Given - dev holds manage, and a file that lowers it, protects dev, and fails after
        const on = await scoped(manages);
        await applied(on);
        lay(on, `poem: fail\n${uses}${guards}`);

        // When - it is applied
        const [exit] = await applied(on);

        // Then - the lower scope and the protection are in place
        expect([exit, await kept(on)]).toStrictEqual([1, [[dev, ['machines:use'], true]]]);
    });

    test('a protection is loosened only once everything else went well', async () => {
        // Given - a protected dev, and a file that no longer protects it and fails
        const on = await scoped(guards);
        await applied(on);
        lay(on, 'poem: fail\n');

        // When - it is applied
        const [exit] = await applied(on);

        // Then - dev is still protected
        expect([exit, await kept(on)]).toStrictEqual([1, [[dev, [], true]]]);
    });

    test('an edit of the followed file gives nothing, and one after the plan refuses the apply', async () => {
        // Given - dev follows a file with no scope, planned
        const on = await scoped('poem: hello\n');
        await ask(on, 'machinefile', 'follow', '--on', 'dev', file);
        const before = await planned(on);

        // When - somebody adds a scope, and the apply runs under the plan read before
        lay(on, `${manages}poem: hello\n`);
        const early = await kept(on);
        const [exit, , said] = await seen(on, before.digest);

        // Then - nothing was given, neither by the edit nor by the apply
        expect([early, exit === 0, await kept(on)]).toStrictEqual([[], false, []]);
        expect(said).toContain('machinefile.plan-changed');
    });

    test('unfollowing withdraws both, and its confirmation says so', async () => {
        // Given - dev follows a file that gave it both
        const on = await scoped(manages + guards);
        await ask(on, 'machinefile', 'follow', '--on', 'dev', file);
        await applied(on);

        // When - it is asked to follow none, first without a word, then with one
        const { 2: asked } = await on.run('machinefile', 'unfollow', '--on', 'dev');
        const held = await kept(on);
        const [exit] = await on.run('machinefile', 'unfollow', '--on', 'dev', '--yes');

        // Then - the question said it, and nothing is kept
        expect(asked).toContain('its scopes and its protection are withdrawn');
        expect([held.length, exit, await kept(on)]).toStrictEqual([1, 0, []]);
    });

    test('a machine that follows no file loses its scopes at an unfollow all the same', async () => {
        // Given - dev was given a scope by a file it does not follow
        const on = await scoped(manages);
        await applied(on);

        // When - it is asked to follow none
        const [exit] = await on.run('machinefile', 'unfollow', '--on', 'dev', '--yes');

        // Then - nothing is kept
        expect([exit, await kept(on)]).toStrictEqual([0, []]);
    });

    test('a listing says a machine whose scopes differ from its file', async () => {
        // Given - dev follows a file it was not given
        const on = await scoped(manages);
        await ask(on, 'machinefile', 'follow', '--on', 'dev', file);

        // When - it is listed before the apply and after
        const before = await ask(on, 'machinefile', 'list', '--on', 'dev');
        await applied(on);
        const after = await ask(on, 'machinefile', 'list', '--on', 'dev');

        // Then - it differs, then it does not
        expect(before).toContain('"matches":false');
        expect(after).toContain('"matches":true');
        expect(notes(await planned(on))).toBe('');
    });
});
