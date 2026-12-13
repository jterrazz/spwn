import type { App } from '../../../../../plugin/manifest.ts';
import { document } from '../../../../../plugin/manifest.ts';
import { managerKeys, resolve, unruled } from '../../../internal/domain/method.ts';
import type { Facts, Policy, System } from '../../../internal/domain/method.ts';

const ubuntu: System = { families: ['debian', 'linux'], os: 'linux', ways: ['apt'] };
const brewed: System = { families: [], os: 'macos', ways: ['brew', 'cask'] };
const bare: System = { families: [], os: 'macos', ways: [] };

// value: ripgrep as the store names it: by Homebrew, apt and uv, and a script for Linux of its own.
const ripgrep: App = {
    from: {
        apt: ['ripgrep'],
        brew: 'ripgrep',
        script: [{ creates: '~/.local/bin/rg', family: 'linux', run: 'install-rg' }],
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
            { from: { bun: 'x', script: [{ creates: '~/x', run: 'x' }] } },
            on(ubuntu),
            'script',
        ],
    ])('%s', (_does, app, facts, wins) => {
        // When - the item is resolved
        const got = chosen(app, facts);

        // Then - the manager named wins
        expect(got).toBe(wins);
    });

    // invariant: the chain's policy orders the managers held (`prefer`), drops some (`deny`), and pins one item to one
    // manager (`via`), which never falls back.
    test.each([
        ['prefer puts uv before apt', { deny: [], prefer: ['uv', 'apt'] }, 'uv (brought)'],
        ['prefer of a manager held wins over the home manager', { deny: [], prefer: ['script'] }, 'script'],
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
        // When - ripgrep is resolved on Ubuntu under the policy
        const got = chosen(ripgrep, on(ubuntu), policy);

        // Then - the policy's manager wins, or the pin refuses
        expect(got).toBe(wins);
    });

    // invariant: an item recorded with a manager stays with it while that manager is a candidate, whatever `prefer`
    // says now: a preference never installs a second copy (RECONCILED 6.1, decided 8).
    test('an item installed by apt stays with apt when prefer now names uv first', () => {
        // When - ripgrep, recorded with apt, is resolved under a policy that prefers uv
        const got = chosen(ripgrep, on(ubuntu, { held: 'apt' }), { deny: [], prefer: ['uv'] });

        // Then - apt keeps it
        expect(got).toBe('apt');
    });

    // invariant: a manager the machine lacks that is no home manager is brought only when a file names it: under
    // `prefer:`, `via:`, or as a plugin the plan's file names; otherwise the item is refused with each candidate and why.
    test('Bun is brought only when a file names it', () => {
        // Given - an item Bun alone installs
        const tool: App = { from: { bun: 'tool' } };

        // When - it is resolved with no file naming Bun, with prefer naming it, and with Bun's plugin named
        const alone = chosen(tool, on(ubuntu));
        const preferred = chosen(tool, on(ubuntu), { deny: [], prefer: ['bun'] });
        const named = chosen(tool, on(ubuntu, { named: ['bun'] }));

        // Then - only the two that name it bring Bun
        expect([alone, preferred, named]).toStrictEqual([
            'plugins.no-manager: ripgrep on linux: bun: it is not on the machine, and no file names it under `prefer:` or `via:`',
            'bun (brought)',
            'bun (brought)',
        ]);
    });

    // invariant: a version asked keeps only the managers that install a version they are asked for; this build
    // compiles none, so a pinned version is refused with each manager named.
    test('a version asked of a manager that cannot install one is refused', () => {
        // When - ripgrep is resolved pinned to a version
        const got = chosen(ripgrep, on(ubuntu), { deny: [], prefer: [], version: '14' });

        // Then - every candidate falls, said
        expect(got).toBe(
            'plugins.no-manager: ripgrep on linux: apt: it cannot install version 14; uv: it cannot install version 14; script: it cannot install version 14',
        );
    });

    // invariant: an app with no way for the system is refused as before: no manager names it there.
    test('an app named for macOS alone is refused on Ubuntu', () => {
        // When - a cask is resolved on Ubuntu
        const got = chosen({ from: { cask: 'zed' } }, on(ubuntu));

        // Then - no way for Linux
        expect(got).toBe('plugins.no-method: ripgrep on linux');
    });

    // invariant: the keys of `from:` are the managers this build compiles a provider for, one list in two places held
    // equal: a key no provider owns is refused by the plugin API.
    test('the keys of from: are the keys of the registry of providers', () => {
        // Given - the shape of an app as the plugin API describes it
        const app = document.describe().fields.find((field) => field.key === 'app')?.shape;
        const from = app?.fields.find((field) => field.key === 'from')?.shape;

        // Then - its keys are the registry's
        expect(from?.fields.map((field) => field.key).toSorted()).toStrictEqual(
            [...managerKeys].toSorted(),
        );
    });
});
