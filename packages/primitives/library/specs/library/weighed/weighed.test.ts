import { background } from '@spwn/core/kernel/confirmation/context';
import { held } from '@spwn/core/kernel/failure/failure';

import { changing, refusal, world } from '../../../__tests__/library/world.ts';
import type { ChangeInput } from '../../../contract/inputs.ts';
import type { Verdict } from '../../../internal/application/gateway/gateways.ts';

const context = background();
const bytes = (text: string): Uint8Array => new TextEncoder().encode(text);

const lost: Verdict = {
    reached: [],
    refused: ['machinefile.no-file: @fleet/old'],
    unread: 'machinefile.no-file: @fleet/old',
};

const missing = (name: string): string => `plugins: library.no-file: @fleet/${name}`;

// value: what the brick that plans says of a file whose plugins `gone` and `lost` are nowhere: the first it meets.
function firstMissing(_file: string, raw: string | undefined): undefined | Verdict {
    const first = ['gone', 'lost'].find((name) => raw?.includes(`- ${name}`) === true);
    return first === undefined
        ? undefined
        : { given: new Map(), reached: [], refused: [missing(first)] };
}

type Given = ReturnType<typeof world>;

async function planOf({ library }: Given, name: string, change: Partial<ChangeInput>) {
    const { steps } = await library.changing(context, changing(name, change));
    return steps.join('\n');
}

// value: why a change is refused, as a person reads it: its cause, then what to do.
async function refusedBy({ library }: Given, name: string, change: Partial<ChangeInput>) {
    try {
        await library.change(context, changing(name, change));
        return 'none';
    } catch (error) {
        const failure = held(error);
        return `${failure?.message ?? ''} | ${failure?.repair ?? ''}`;
    }
}

function faulty(plugins: readonly string[]): Given {
    const given = world({ verdict: firstMissing });
    const lines = plugins.map((name) => `  - ${name}\n`).join('');
    given.fleet.files.set(
        'machinefiles/web.yaml',
        bytes(`kind: machinefile\nsummary: Web.\nplugins:\n${lines}`),
    );
    return given;
}

describe('weighed', () => {
    test('a new parent nobody can read is refused, and the file named is that one', async () => {
        // Given - a file that reads well, and a parent whose own parent is torn
        const given = world({
            verdict: (_file, raw) =>
                raw?.includes('@fleet/web') === true
                    ? { reached: [], refused: ['torn'], unread: 'library.unreadable: @fleet/base' }
                    : undefined,
        });
        const before = given.yours.text('machinefiles/dev.yaml');

        // When - it is given as the parent
        const said = await refusedBy(given, 'dev', { extends: '@fleet/web' });

        // Then - what cannot be read is named, in its own words, and nothing is written
        expect(said).toContain('library.value-refused: dev: library.unreadable: @fleet/base');
        expect(said).toContain('repair the file the cause names, or give another parent');
        expect(given.yours.text('machinefiles/dev.yaml')).toBe(before);
    });

    test('a parent that is gone is replaced, and the plan says the old rights cannot be known', async () => {
        // Given - a file whose parent was renamed
        const given = world({
            verdict: (_file, raw) => (raw?.includes('@fleet/old') === true ? lost : undefined),
        });
        given.fleet.files.set(
            'machinefiles/web.yaml',
            bytes("kind: machinefile\nsummary: Web.\nextends: '@fleet/old'\n"),
        );

        // When - the change to its new name is foretold, then made
        const plan = await planOf(given, '@fleet/web', { extends: '@fleet/base' });
        const made = await given.library.change(
            context,
            changing('@fleet/web', { extends: '@fleet/base' }),
        );

        // Then - it is written, and the plan left the choice to the person
        expect(plan).toContain(
            'What the machine could ask of Spwn, and its protection, before this change cannot be known: @fleet/web: machinefile.no-file: @fleet/old. From now on `spwn` is not set, and `protected` is not set',
        );
        expect(made.changed).toBe(true);
        expect(given.fleet.text('machinefiles/web.yaml')).toContain("'@fleet/base'");
    });

    test('a change of parent says the plugins and the size that go with the old one', async () => {
        // Given - a file that takes its packs, its plugins and its size from its parent
        const given = world({
            verdict: (file, raw) =>
                file === '@fleet/web' && raw?.includes('@fleet/other') === true
                    ? {
                          given: new Map([
                              ['plugins', { document: '["lint"]', file: '@fleet/other' }],
                          ]),
                          reached: [],
                          refused: [],
                      }
                    : undefined,
        });
        given.fleet.files.set(
            'machinefiles/other.yaml',
            bytes('kind: machinefile\nsummary: Other.\nplugins: [lint]\n'),
        );

        // When - it is given another parent
        const plan = await planOf(given, '@fleet/web', { extends: '@fleet/other' });

        // Then - what it loses is there by its name, and what both give is not
        expect(plan).toContain(
            'The file no longer takes from its old parent: packs @fleet/tools-base, plugins @fleet/node, size cpus 2, memory 4G',
        );
    });

    test('one of two missing plugins is dropped, and the other is said', async () => {
        // Given - a file that lists two plugins that are nowhere
        const given = faulty(['gone', 'lost']);

        // When - the first is dropped
        const plan = await planOf(given, '@fleet/web', { drop: ['@fleet/gone'] });
        const made = await given.library.change(
            context,
            changing('@fleet/web', { drop: ['@fleet/gone'] }),
        );

        // Then - the file is a step nearer, and the plan says what it still holds
        expect(plan).toContain(
            `The file still holds a fault, which this change does not repair: ${missing('lost')}`,
        );
        expect(made.changed).toBe(true);
        expect(given.fleet.text('machinefiles/web.yaml')).not.toContain('gone');
    });

    test('the second of two missing plugins is dropped as well as the first', async () => {
        // Given - a file whose first missing plugin hides the second
        const given = faulty(['gone', 'lost']);

        // When - the one that is hidden is dropped
        const plan = await planOf(given, '@fleet/web', { drop: ['@fleet/lost'] });

        // Then - it is taken out, and the plan says the one that stays
        expect(plan).toContain(
            `The file still holds a fault, which this change does not repair: ${missing('gone')}`,
        );
    });

    test('a plugin that is there is not dropped from a file at fault', async () => {
        // Given - a file that lists one plugin nowhere, beside one that is there
        const given = faulty(['gone', 'lint']);

        // When - the one that is there is dropped
        const said = await refusedBy(given, '@fleet/web', { drop: ['@fleet/lint'] });

        // Then - the fault to repair first is named
        expect(said).toContain(missing('gone'));
    });

    test.each(['@fleet/gone', 'gone'])(
        'a fault about the piece dropped is not left: %s',
        async (said) => {
            // Given - a file whose lint asks a plugin that is nowhere, once the file lists it no more
            const given = world({
                verdict: (_file, raw) => ({
                    given: new Map(),
                    reached: [],
                    refused: [
                        raw?.includes('- gone') === true ? missing('gone') : `lint asks ${said}.`,
                    ],
                }),
            });
            given.fleet.files.set(
                'machinefiles/web.yaml',
                bytes('kind: machinefile\nsummary: Web.\nplugins:\n  - gone\n  - lint\n'),
            );

            // When - it is dropped
            const refused = await refusedBy(given, '@fleet/web', { drop: ['@fleet/gone'] });

            // Then - nothing is written, and the fault is named
            expect(refused).toContain(`lint asks ${said}`);
            expect(given.fleet.text('machinefiles/web.yaml')).toContain('gone');
        },
    );

    test('a fault copied with a list is named in the parent it came from', async () => {
        // Given - a file that takes from its parent a list with a plugin that is nowhere
        const given = world({
            verdict: (file, raw) => {
                const holder = raw?.includes('plugins:') === true ? file : '@fleet/base';
                const plugins = { document: '["gone"]', file: holder };
                return {
                    given: new Map([['plugins', plugins]]),
                    reached: [],
                    refused: [missing('gone')],
                };
            },
        });

        // When - a plugin is added to a copy of that list
        const said = await refusedBy(given, '@fleet/web', { add: ['@spwn/git'], own: 'true' });

        // Then - the parent is the one to repair
        expect(said).toContain(`@fleet/base: ${missing('gone')}`);
    });

    test('a new parent that gives rights is said with them when the old ones cannot be known', async () => {
        // Given - a file whose parent is gone, and a parent that lets the machine ask something
        const spwn = { document: '{"scopes":["read"]}', file: '@fleet/base' };
        const given = world({
            verdict: (_file, raw) =>
                raw?.includes('@fleet/old') === true
                    ? lost
                    : { given: new Map([['spwn', spwn]]), reached: [], refused: [] },
        });
        given.fleet.files.set(
            'machinefiles/web.yaml',
            bytes("kind: machinefile\nsummary: Web.\nextends: '@fleet/old'\n"),
        );

        // When - the change is foretold
        const plan = await planOf(given, '@fleet/web', { extends: '@fleet/base' });

        // Then - what the machine may ask from now on is there, with its file
        expect(plan).toContain(
            'From now on `spwn` is {"scopes":["read"]}, from @fleet/base, and `protected` is not set',
        );
    });

    test('nothing is said of the rights of a file nobody can read after the change either', async () => {
        // Given - a file that builds on the one that changes, and on a parent that is gone
        const given = world({ verdict: (file) => (file === '@fleet/web' ? lost : undefined) });
        given.fleet.files.set(
            'machinefiles/other.yaml',
            bytes('kind: machinefile\nsummary: Other.\n'),
        );

        // When - the one that changes is given a parent
        const plan = await planOf(given, '@fleet/base', { extends: '@fleet/other' });

        // Then - the file is named at fault, and no right of it is foretold
        expect(plan).toContain('so the change is not proved on them: @fleet/web');
        expect(plan).not.toContain('From now on');
    });

    test('a fault two parents share is named in the new one', async () => {
        // Given - a file whose old and new parents list the same plugin that is nowhere
        const given = world({
            verdict: (_file, raw) => {
                const holder = raw?.includes('@fleet/old') === true ? '@fleet/old' : '@fleet/base';
                const plugins = { document: '["gone"]', file: holder };
                return {
                    given: new Map([['plugins', plugins]]),
                    reached: [],
                    refused: [missing('gone')],
                };
            },
        });
        given.fleet.files.set(
            'machinefiles/web.yaml',
            bytes("kind: machinefile\nsummary: Web.\nextends: '@fleet/old'\n"),
        );

        // When - its parent is replaced
        const said = await refusedBy(given, '@fleet/web', { extends: '@fleet/base' });

        // Then - the new parent is the one to repair
        expect(said).toContain(`@fleet/base: ${missing('gone')}`);
    });

    test('a change that is not of a parent says nothing of rights, of a file it made readable too', async () => {
        // Given - a file nobody can read until the one it builds on changes
        const seen: string[] = [];
        const given = world({
            verdict: (file) => {
                seen.push(file);
                const isFirst = seen.filter((one) => one === '@fleet/web').length === 1;
                return file === '@fleet/web' && isFirst ? lost : undefined;
            },
        });

        // When - a plugin is added there
        const plan = await planOf(given, '@fleet/base', { add: ['@spwn/git'] });

        // Then - the file was judged, and no right is foretold
        expect(seen).toContain('@fleet/web');
        expect(plan).not.toContain('From now on');
    });

    test('a change that hides one fault and adds to the file is refused as a file already at fault', async () => {
        // Given - the same file
        const given = faulty(['gone', 'lost']);

        // When - the first is dropped while another is added
        const said = await refusedBy(given, '@fleet/web', {
            add: ['@spwn/git'],
            drop: ['@fleet/gone'],
        });

        // Then - the fault that stays is not said to be the change's own
        expect(said).toContain(missing('lost'));
        expect(said).toContain('repair the fault the cause names');
    });

    test('a Machinefile already at fault is named, and never said to be proved', async () => {
        // Given - a pack two files reach, one of them at fault before the change
        const given = world({
            verdict: (file) =>
                file === '@fleet/web'
                    ? { given: new Map(), reached: [], refused: [missing('gone')] }
                    : undefined,
        });

        // When - a plugin is added to the pack
        const plan = await planOf(given, '@fleet/tools-base', { add: ['@spwn/git'] });

        // Then - that file alone is said
        expect(plan).toContain(
            'These Machinefiles already hold a fault, so the change is not proved on them: @fleet/web',
        );
    });

    test('a pack that already holds a fault of its own is refused before anything is weighed', async () => {
        // Given - a pack that says its own name, which no Machinefile lists
        const given = world();
        given.fleet.files.set(
            'packs/bare.yaml',
            bytes('kind: pack\nname: bare\nplugins:\n  - lint\n'),
        );

        // When - a plugin is added to it
        const said = await refusedBy(given, '@fleet/bare', { add: ['@spwn/git'] });

        // Then - its fault is named first, and nothing is written
        expect(said).toContain('library.value-refused: @fleet/bare: ');
        expect(said).toContain('repair the fault the cause names');
        expect(given.fleet.text('packs/bare.yaml')).not.toContain('@spwn/git');
    });

    test('a plugin of a pack nobody can read is said to be unknown, not absent', async () => {
        // Given - a file whose one pack is torn
        const given = world();
        given.yours.files.set(
            'machinefiles/dev.yaml',
            bytes('kind: machinefile\nsummary: Dev.\npacks:\n  - torn\n'),
        );

        // When - a plugin that pack may hold is dropped
        const asked = { drop: ['@spwn/git'] };
        const said = await refusedBy(given, 'dev', asked);

        // Then - the pack is named, with its repair
        const made = given.library.change(context, changing('dev', asked));
        await expect(refusal(made)).resolves.toBe('library.through-pack');
        expect(said).toContain('@spwn/git, by torn');
        expect(said).toContain('repair the pack the cause names');
        expect(said).not.toContain('is not in');
    });

    test('a pack is never sent to the page of a Machinefile', async () => {
        // Given - a pack that does not list git

        // When - git is dropped from it
        const said = await refusedBy(world(), '@fleet/tools-base', { drop: ['@spwn/git'] });

        // Then - the repair reads the pack
        expect(said).toContain('@spwn/git is not in @fleet/tools-base');
        expect(said).toContain('library show');
        expect(said).not.toContain('machinefile show');
    });
});
