import type { App } from '../../../../../plugin/manifest.ts';
import { document } from '../../../../../plugin/manifest.ts';
import { managerKeys } from '../../../internal/domain/method.ts';
import type { System } from '../../../internal/domain/method.ts';
import { resolve, unruled } from '../../../internal/domain/resolution.ts';
import type { Facts, Policy } from '../../../internal/domain/resolution.ts';

const ubuntu: System = { families: ['debian', 'linux'], os: 'linux', ways: ['apt'] };
const brewed: System = { families: [], os: 'macos', ways: ['brew', 'cask'] };
const bare: System = { families: [], os: 'macos', ways: [] };

// value: ripgrep as the store names it: by Homebrew, apt and uv, and a script for Linux of its own.
const ripgrep: App = {
    install: {
        apt: ['ripgrep'],
        brew: 'ripgrep',
        script: [
            { 'installed-if': { path: ['~/.local/bin/rg'] }, family: 'linux', run: 'install-rg' },
        ],
        uv: 'ripgrep',
    },
};

function on(system: System, more: Partial<Facts> = {}): Facts {
    return { named: [], system, ...more };
}

function chosen(app: App, facts: Facts, policy: Policy = unruled): string {
    try {
        const resolution = resolve('ripgrep', app, facts, policy);
        return `${resolution.method.manager}${resolution.bootstraps ? ' (brought)' : ''}`;
    } catch (error) {
        return error instanceof Error ? error.message : String(error);
    }
}

describe('resolve', () => {
    // invariant: with no policy, the managers the machine holds win in rank order, the home manager first; a manager
    // the machine lacks wins only where no held one can install the item (ADR-022: the available one first).
    test.each([
        ['apt, the home manager of Ubuntu, wins there', ripgrep, on(ubuntu), 'apt'],
        ['Homebrew wins on a Mac that has it', ripgrep, on(brewed), 'brew'],
        [
            'on a Mac with no Homebrew, Homebrew is the home manager the plan brings',
            ripgrep,
            on(bare),
            'brew (brought)',
        ],
        [
            'a script is always on the machine, so it wins over a manager the plan would bring',
            { install: { bun: 'x', script: [{ 'installed-if': { path: ['~/x'] }, run: 'x' }] } },
            on(ubuntu),
            'script',
        ],
    ])('%s', (_does, app, facts, wins) => {
        // Given - the item and the machine of the row

        // When - the item is resolved
        const got = chosen(app, facts);

        // Then - the manager named wins
        expect(got).toBe(wins);
    });

    // invariant: the chain's policy orders the managers held (`prefer`), drops some (`deny`), and pins one item to one
    // manager (`via`), which never falls back.
    test.each([
        [
            'a preferred manager absent does not beat a present one',
            { deny: [], prefer: ['uv', 'apt'] },
            'apt',
        ],
        [
            'prefer of a manager held wins over the home manager',
            { deny: [], prefer: ['script'] },
            'script',
        ],
        ['deny drops the home manager', { deny: ['apt'], prefer: [] }, 'script'],
        ['via pins one manager', { deny: [], prefer: [], via: 'uv' }, 'uv (brought)'],
        [
            'a pin to a manager the item does not name never falls back',
            { deny: [], prefer: [], via: 'mise' },
            'plugins.pinned-unavailable: ripgrep via mise on linux: apt: the file pins mise; uv: the file pins mise; script: the file pins mise',
        ],
        [
            'a pin to a denied manager never falls back',
            { deny: ['uv'], prefer: [], via: 'uv' },
            'plugins.pinned-unavailable: ripgrep via uv on linux: uv: denied; apt: the file pins uv; script: the file pins uv',
        ],
    ])('%s', (_does, policy, wins) => {
        // Given - ripgrep, and an Ubuntu that holds apt alone

        // When - ripgrep is resolved on Ubuntu under the policy
        const got = chosen(ripgrep, on(ubuntu), policy);

        // Then - the policy's manager wins, or the pin refuses
        expect(got).toBe(wins);
    });

    // invariant: of the managers present, `prefer` picks: uv on the machine and preferred wins over apt, the home
    // manager; with no policy the rank picks apt (ADR-022: "celui qu'est dispo, ou celui préféré si plusieurs dispo").
    test.each([
        ['uv present and preferred wins over apt', { deny: [], prefer: ['uv'] }, 'uv'],
        ['uv present and no policy leaves apt first by rank', unruled, 'apt'],
    ])('%s', (_does, policy: Policy, wins) => {
        // Given - an Ubuntu that holds uv beside apt
        const facts = on({ ...ubuntu, ways: ['apt', 'uv'] });

        // When - ripgrep is resolved under the policy
        const got = chosen(ripgrep, facts, policy);

        // Then - the manager named wins, and none is brought
        expect(got).toBe(wins);
    });

    // invariant: an item held by a manager stays with it while that manager is one of its ways, whatever the policy
    // says now: a `prefer`, a `deny` or a `via` that picks another manager never installs a second copy; the item is
    // kept, and the resolution names the manager the policy picks now, or none (ADR-022, RECONCILED 6.1, decided 8),
    // and what in the policy forbids the manager it is kept by, a `deny` of it or a `via` to another, never a `prefer`.
    test.each([
        ['prefer now names uv first, absent', { deny: [], prefer: ['uv'] }, 'stays', 'allowed'],
        [
            'prefer names a manager held that wins now',
            { deny: [], prefer: ['script'] },
            'script',
            'allowed',
        ],
        ['deny now names apt', { deny: ['apt'], prefer: [] }, 'script', 'the file denies apt'],
        ['via now pins uv', { deny: [], prefer: [], via: 'uv' }, 'uv', 'the file pins uv'],
        [
            'via now pins a manager the item does not name',
            { deny: [], prefer: [], via: 'mise' },
            '',
            'the file pins mise',
        ],
        ['via pins apt itself', { deny: [], prefer: [], via: 'apt' }, 'stays', 'allowed'],
    ])(
        'an item installed by apt stays with apt when %s',
        (_does, policy: Policy, moves, forbidden) => {
            // Given - ripgrep, held by apt on an Ubuntu that holds apt alone

            // When - ripgrep, held by apt, is resolved under the new policy
            const resolution = resolve('ripgrep', ripgrep, on(ubuntu, { held: 'apt' }), policy);

            // Then - apt keeps it, nothing is brought, the manager the policy picks now is named, and what forbids apt
            expect([
                resolution.method.manager,
                resolution.bootstraps,
                resolution.moves ?? 'stays',
                resolution.forbidden ?? 'allowed',
            ]).toStrictEqual(['apt', false, moves, forbidden]);
        },
    );

    // invariant: an item held by Bun, a manager that keeps no record, stays with Bun when `managers.prefer` names Homebrew:
    // the globals of Bun are what holds it (`held`), and no second copy is installed beside it.
    test('an item held by Bun stays with Bun when prefer names Homebrew', () => {
        // Given - a Mac with Homebrew and Bun, and a tool both can install, held by Bun
        const tool: App = { install: { brew: 'tool', bun: 'tool' } };
        const facts = on({ ...brewed, ways: ['brew', 'cask', 'bun'] }, { held: 'bun' });

        // When - it is resolved under a policy that prefers Homebrew
        const resolution = resolve('tool', tool, facts, { deny: [], prefer: ['brew'] });

        // Then - Bun keeps it, and Homebrew is named as the manager the policy picks
        expect([resolution.method.manager, resolution.moves]).toStrictEqual(['bun', 'brew']);
    });

    // invariant: the manager an app says it is installed by moves nothing: what it installed is as the file asks, and what
    // another manager installed stays there, as wanted, unless a file rules otherwise.
    test.each([
        ['mise', [], 'stays'],
        ['apt', [], 'stays'],
        ['mise', ['apt'], 'apt'],
    ])(
        'an app that prefers mise, held by %s, stays with it under prefer %j',
        (held, prefer, moves) => {
            // Given - an Ubuntu that holds both managers, and an app both can install
            const app: App = { install: { apt: ['tool'], mise: 'tool' } };
            const facts = on({ ...ubuntu, ways: ['apt', 'mise'] }, { held, prefers: 'mise' });

            // When - it is resolved
            const resolution = resolve('tool', app, facts, { deny: [], prefer });

            // Then - its manager keeps it, and only the file names another
            expect([resolution.method.manager, resolution.moves ?? 'stays']).toStrictEqual([
                held,
                moves,
            ]);
        },
    );

    // invariant: Bun on the machine and preferred wins over Homebrew; with no policy Homebrew wins by rank; Bun
    // present is never brought (ADR-022: the present managers first).
    test.each([
        ['Bun present and preferred wins', { deny: [], prefer: ['bun'] }, 'bun'],
        ['Bun present and no policy leaves Homebrew first', unruled, 'brew'],
    ])('%s', (_does, policy: Policy, wins) => {
        // Given - a Mac with Homebrew and Bun, and a tool both can install
        const tool: App = { install: { brew: 'tool', bun: 'tool' } };

        // When - it is resolved under the policy
        const got = chosen(tool, on({ ...brewed, ways: ['brew', 'cask', 'bun'] }), policy);

        // Then - the manager named wins, and none is brought
        expect(got).toBe(wins);
    });

    // invariant: a manager the machine lacks that is no home manager is brought only when a file names it: under
    // `managers.prefer`, `via:`, or as a plugin the plan's file names; otherwise the item is refused with each candidate and why.
    test('bun is brought only when a file names it', () => {
        // Given - an item Bun alone installs
        const tool: App = { install: { bun: 'tool' } };

        // When - it is resolved with no file naming Bun, with prefer naming it, and with Bun's plugin named
        const alone = chosen(tool, on(ubuntu));
        const preferred = chosen(tool, on(ubuntu), { deny: [], prefer: ['bun'] });
        const named = chosen(tool, on(ubuntu, { named: ['bun'] }));

        // Then - only the two that name it bring Bun
        expect([alone, preferred, named]).toStrictEqual([
            'plugins.no-manager: ripgrep on linux: bun: it is not on the machine, and no file names it under `managers.prefer` or `via:`',
            'bun (brought)',
            'bun (brought)',
        ]);
    });

    // invariant: a version asked keeps only the managers that install a version they are asked for; this build
    // compiles none, so a pinned version is refused with each manager named.
    test('a version asked of a manager that cannot install one is refused', () => {
        // Given - ripgrep, on an Ubuntu

        // When - ripgrep is resolved pinned to a version
        const got = chosen(ripgrep, on(ubuntu), { deny: [], prefer: [], version: '14' });

        // Then - every candidate falls, said
        expect(got).toBe(
            'plugins.no-manager: ripgrep on linux: apt: it cannot install version 14; uv: it cannot install version 14; script: it cannot install version 14',
        );
    });

    // invariant: a word of a policy names a manager and covers every key it answers to (`covers`): `brew` is Homebrew
    // whole, its casks as its formulae, as `--manager brew` reads it; `cask` is the casks alone.
    test.each([
        [
            'managers.deny: [brew] leaves Homebrew no cask to install',
            { install: { cask: 'zed' } },
            { deny: ['brew'], prefer: [] },
            'plugins.no-manager: zed on macos: cask: denied',
        ],
        [
            'managers.deny: [cask] leaves the formula',
            { install: { brew: 'zed', cask: 'zed' } },
            { deny: ['cask'], prefer: [] },
            'brew',
        ],
        [
            'managers.prefer: [bun, brew] orders the cask with Homebrew, after Bun',
            { install: { bun: 'zed', cask: 'zed' } },
            { deny: [], prefer: ['bun', 'brew'] },
            'bun',
        ],
        [
            'managers.prefer: [brew, bun] orders the cask with Homebrew, before Bun',
            { install: { bun: 'zed', cask: 'zed' } },
            { deny: [], prefer: ['brew', 'bun'] },
            'cask',
        ],
        [
            'via: brew keeps the cask',
            { install: { bun: 'zed', cask: 'zed' } },
            { deny: [], prefer: [], via: 'brew' },
            'cask',
        ],
    ])('on a Mac, %s', (_does, app: App, policy: Policy, wins) => {
        // Given - a Mac with Homebrew and Bun, and the app of the row

        // When - it is resolved under the policy
        let got: string;
        try {
            got = resolve('zed', app, on({ ...brewed, ways: ['brew', 'cask', 'bun'] }), policy)
                .method.manager;
        } catch (error) {
            got = error instanceof Error ? error.message : String(error);
        }

        // Then - the word named covers the cask as Homebrew's
        expect(got).toBe(wins);
    });

    // invariant: an item a cask holds, under a file that now denies `brew`, is kept and named forbidden by the word the
    // file wrote, so a plan that would run Homebrew for it is refused.
    test('a cask held under deny: [brew] is forbidden, named by brew', () => {
        // Given - a Mac with Homebrew, and an app held by its cask

        // When - it is resolved under deny: [brew]
        const resolution = resolve(
            'zed',
            { install: { cask: 'zed' } },
            on(brewed, { held: 'cask' }),
            {
                deny: ['brew'],
                prefer: [],
            },
        );

        // Then - the cask keeps it, forbidden by the file's word
        expect([resolution.method.manager, resolution.moves, resolution.forbidden]).toStrictEqual([
            'cask',
            '',
            'the file denies brew',
        ]);
    });

    // invariant: an app with no way for the system is refused as before: no manager names it there.
    test('an app named for macOS alone is refused on Ubuntu', () => {
        // Given - an app Homebrew's casks alone install

        // When - a cask is resolved on Ubuntu
        const got = chosen({ install: { cask: 'zed' } }, on(ubuntu));

        // Then - no way for Linux
        expect(got).toBe('plugins.no-method: ripgrep on linux');
    });

    // invariant: the keys of `install:` are the managers this build compiles a provider for, one list in two places held
    // equal: a key no provider owns is refused by the plugin API.
    test('the keys of install: are the keys of the registry of providers', () => {
        // Given - the shape of an app as the plugin API describes it
        const app = document.describe().fields.find((field) => field.key === 'app')?.shape;
        const install = app?.fields.find((field) => field.key === 'install')?.shape;

        // Then - its keys are the registry's
        expect(install?.fields.map((field) => field.key).toSorted()).toStrictEqual(
            [...managerKeys].toSorted(),
        );
    });
});
