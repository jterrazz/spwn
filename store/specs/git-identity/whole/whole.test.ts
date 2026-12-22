import { effect } from '../../../plugins/git-identity/effect.ts';
import { forgetHomes, homeOf } from '../__setup__/real.ts';

const his = '[user]\n\tname = His\n\temail = his@example.com\n[include]\n\tpath = ~/work\n';
const grounds = [
    ['a fresh home', {}],
    ['a home with an identity of its own', { '.gitconfig': his, work: '[user]\n\tname = Work\n' }],
] as const;
const value = 'Ada Lovelace <ada@example.com>';

describe('whole', () => {
    afterEach(forgetHomes);

    test.each(grounds)(
        'an identity set on %s is read by git, then taken back whole',
        (_on, laid) => {
            // Given - the home, and the steps of two identities
            const home = homeOf(laid);
            const before = home.files();
            const steps = effect().set?.(value) ?? [];
            const declared = new Set(
                [...steps, ...effect().undo].flatMap((step) => step.files()),
            );

            // When - one is set, then the other, then taken back
            const exits = [
                home.run(steps),
                home.run(effect().set?.('Spwn <spwn@example.com>') ?? []),
            ];
            const read = [home.git('user.name'), home.git('user.email')];
            const touched = Object.entries(home.files()).filter(
                ([path, text]) => before[path] !== text,
            );
            const undone = home.run(effect().undo);

            // Then - each step ran, git read the last, only declared files changed, and the home is as it was
            expect([...exits, undone].flat().filter((exit) => exit !== 0)).toStrictEqual([]);
            expect(read).toStrictEqual(['Spwn', 'spwn@example.com']);
            expect(
                touched.map(([path]) => path).filter((path) => !declared.has(path)),
            ).toStrictEqual([]);
            expect(home.files()).toStrictEqual(before);
        },
    );

    test.each(grounds)(
        'a set stopped after any step on %s is finished by the next',
        (_on, laid) => {
            // Given - what one whole set leaves
            const steps = effect().set?.(value) ?? [];
            const once = homeOf(laid);
            once.run(steps);

            // When - a set is stopped after each step, then run again whole
            const left = steps.slice(1).map((_step, at) => {
                const home = homeOf(laid);
                home.run(steps.slice(0, at + 1));
                const again = home.run(steps);
                return [again.every((exit) => exit === 0), home.files()];
            });

            // Then - each leaves the same
            expect(left).toStrictEqual(steps.slice(1).map(() => [true, once.files()]));
        },
    );
});
