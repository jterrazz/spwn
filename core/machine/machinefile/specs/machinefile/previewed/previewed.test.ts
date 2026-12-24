import { settled } from '@spwn/test/double';

import { mark as marking } from '../../../../../extension/__tests__/__setup__/machine.ts';
import { remember } from '../../../../../extension/bind.ts';
import { Key } from '../../../../../extension/key.ts';
import type { Traits } from '../../../../../extension/machine.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { held } from '../../../../../kernel/failure/failure.ts';
import { compose } from '../../../composition.ts';
import { applies, follows, nights } from '../../../contract/documents.ts';
import { Foreseeing } from '../../../internal/application/foreseeing.ts';
import { Presses } from '../../../internal/application/presses.ts';
import type { Press } from '../../../internal/application/presses.ts';
import { uncovered, unreadOf, unsaid } from '../../../internal/domain/covering.ts';
import type { Foreseen, Held } from '../../../internal/domain/covering.ts';
import { projectOf as doorOf, sourced } from '../../../internal/infrastructure/files/files.ts';
import { machineOf, projectOf, words } from '../__setup__/proofs.ts';

// value: what a preview keeps that left one thing to the machine, of that kind.
function seen(kind: string): Foreseen {
    return {
        notices: [{ key: 'words', says: 'said before' }],
        sources: [],
        steps: [],
        unknown: [{ key: '', kind, says: 'a thing' }],
    };
}

// value: the differences of a plan with its preview, on a machine whose press a proof changes after the fact, as no call
// of the brick can: each guard is then alone to see it. `meanwhile` is the file it follows once its plan is being read.
async function differing(
    change: Partial<Press>,
    already: readonly (readonly [history: string, one: object])[] = [],
    meanwhile?: string,
): Promise<readonly string[]> {
    const project = await projectOf({ Machinefile: 'words: [hi]\n' });
    const dev = machineOf('dev', compose(project.files, [words], undefined));
    let facts: Traits = dev.facts();
    let reading = false;
    const planned = new Key(words, {
        plan: async (...asked) => {
            if (reading && meanwhile !== undefined) {
                await remember(background(), dev, follows, { file: meanwhile });
            }
            return (await words.plan?.(...asked)) ?? [];
        },
    });
    const presses = new Presses();
    const foreseen = new Foreseeing(sourced(doorOf(project.files), undefined), [planned], {
        blank: (asked) => {
            facts = asked;
            return { machine: dev, unanswered: () => [] };
        },
        creation: async () => await Promise.resolve('one'),
        known: async () => await Promise.resolve(''),
        mark: marking,
        now: () => new Date(0),
        presses,
        told: async () => await Promise.resolve(facts),
        unchosen: 'chosen-at-install',
    });
    const input = { arch: '', machinefile: 'Machinefile', release: '', system: 'ubuntu' };
    const { digest: preview } = await foreseen.preview(background(), input);
    await remember(background(), dev, follows, { file: 'Machinefile' });
    for (const [history, one] of already) {
        await remember(background(), dev, history, one);
    }
    const press = { creation: 'one', file: 'Machinefile', made: 0, preview, word: 'mine' };
    presses.press('dev', { ...press, ...change });
    reading = true;
    const said = await foreseen.covered(background(), dev, { press: 'mine', preview });
    return said.differences;
}

// value: a step that asks apt for `tool` at a version.
function asks(version: string): Held {
    return {
        asked: { name: 'tool', version, way: 'apt' },
        does: `install tool (${version})`,
        key: 'plugins',
        run: ['apt-get', 'install', `tool=${version}`],
    };
}

describe('previewed', () => {
    afterEach(settled);

    test('a preview for a system Spwn makes no machine of is refused before any guest is thought of', async () => {
        // Given - a file, and what a preview is read with, whose blank guest counts each time it is asked for
        const project = await projectOf({ Machinefile: 'words: [hi]\n' });
        let asked = 0;
        const foreseen = new Foreseeing(sourced(doorOf(project.files), undefined), [words], {
            blank: () => {
                asked += 1;
                throw new Error('a guest was asked for');
            },
            creation: async () => await Promise.resolve('one'),
            known: async () => await Promise.resolve(''),
            mark: () => '',
            now: () => new Date(0),
            presses: new Presses(),
            told: async () => await Promise.reject(new Error('a machine was asked')),
            unchosen: 'chosen-at-install',
        });

        // When - it is previewed for a system none is made of
        const refused = await foreseen
            .preview(background(), {
                arch: '',
                machinefile: 'Machinefile',
                release: '',
                system: 'windows',
            })
            .then(
                () => undefined,
                (error: unknown) => held(error),
            );

        // Then - its own mode says it, and no guest was asked for
        expect([refused?.mode.code, refused?.subject, asked]).toStrictEqual([
            'machinefile.no-target',
            'windows',
            0,
        ]);
    });

    // invariant: whether one press may be offered and whether its plan is covered are one rule.
    test('a preview that left a step unread covers no plan, and a sentence it did not say is named', () => {
        // Given - previews that differ by the kind of what only the machine can say
        const kinds = ['chosen', 'held', 'home', 'target', 'command', 'key', 'script'];

        // Then - the three kinds that leave a step unread are each a difference, and so is a new sentence
        expect(kinds.filter((kind) => unreadOf(seen(kind).unknown).length > 0)).toStrictEqual(
            kinds.filter((kind) => unsaid(seen(kind), [], new Set()).length > 0),
        );
        expect(kinds.filter((kind) => unreadOf(seen(kind).unknown).length > 0)).toStrictEqual([
            'command',
            'key',
            'script',
        ]);
        expect(
            unsaid(
                seen('held'),
                [
                    { key: 'words', says: 'said before' },
                    { key: 'words', says: 'said since' },
                    { key: 'words', says: 'of its image' },
                ],
                new Set(['of its image']),
            ).map((one) => one.says),
        ).toStrictEqual(['words: said since: the preview did not say it']);
    });

    test('a press held as it was made leaves no difference', async () => {
        // Given - a machine just made with a preview, and nothing changed since

        // Then - its plan is the preview's
        const differences = await differing({});
        expect(differences).toStrictEqual([]);
    });

    test.each([
        [
            'was made to follow another file',
            { file: 'other.yaml' },
            [],
            'dev was created to follow other.yaml, not Machinefile',
        ],
        [
            'is another creation under the name',
            { creation: 'before' },
            [],
            'dev is not a machine this engine just created with a preview and left as it was made',
        ],
        [
            'had something applied',
            {},
            [[applies, { file: 'Machinefile', keys: {} }] as const],
            'something was already applied to dev',
        ],
        [
            'had a night',
            {},
            [[nights, { at: '2026-12-02T03:00', hour: '03:00' }] as const],
            'something was already applied to dev',
        ],
    ])(
        'a machine that %s is outside its preview, by that alone',
        async (_what, change, already, says) => {
            // Given - a press that one thing alone tells from the machine there

            // Then - that thing is the one difference
            const differences = await differing(change, already);
            expect(differences).toStrictEqual([says]);
        },
    );

    test('a machine that follows another file while its plan is read is outside its preview', async () => {
        // Given - a press of the file previewed, on a machine that follows it

        // When - it follows another one between the plan and the press
        const differences = await differing({}, [], 'other.yaml');

        // Then - the file is the one difference
        expect(differences).toStrictEqual([expect.stringContaining('was created to follow')]);
    });

    test('a step handed another input than the preview showed is a difference, said without what it holds', () => {
        // Given - a step handed an input, known by its mark, and the same step handed another or none
        const step = { does: 'fetch tool', key: 'plugins', run: ['curl', '-K', '-'] };
        const said = (input?: string) =>
            uncovered([{ ...step, input: 'one' }], [{ ...step, input }], '').strange.map(
                (one) => one.says.split('a difference in ')[1],
            );

        // Then - the very input is covered, and any other is said by its name alone
        expect([said('one'), said('two'), said()]).toStrictEqual([
            [],
            ['what it is handed'],
            ['what it is handed'],
        ]);
    });

    test('a guest fills a version only with the words of one', () => {
        // Given - a step whose version was left to the guest
        const mark = 'chosen-at-install';
        const strange = (version: string) =>
            uncovered([asks(mark)], [asks(version)], mark).strange.length;

        // Then - a version is the preview's step, and words that are none are not
        expect(['2.0', '1:2.0~rc1-3', '1.0;reboot', '1.0 other', ''].map(strange)).toStrictEqual([
            0, 0, 1, 1, 1,
        ]);
    });
});
