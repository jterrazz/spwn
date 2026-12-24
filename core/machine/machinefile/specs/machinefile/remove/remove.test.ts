import { settled } from '@spwn/test/double';

import type { Machine } from '../../../../../engine/specs/extensiontest/__setup__/machine.adapter.ts';
import { historyOf } from '../../../../../extension/bind.ts';
import type { Extension } from '../../../../../extension/extension.ts';
import { thisMac } from '../../../../../extension/machine.ts';
import { strict } from '../../../../../extension/strict.ts';
import { given } from '../../../../../kernel/confirmation/confirmation.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { baked, compose } from '../../../composition.ts';
import { applies, plan, record } from '../../../contract/documents.ts';
import {
    chores,
    fails,
    grabby,
    imaged,
    machineOf,
    projectOf,
    refusedOf,
    shownDigest,
    words,
} from '../__setup__/proofs.ts';

// value: the apply as a surface other than the command line asks it, with a yes and no name.
function confirmedYes(part: Extension, machine: Machine): (raw: string) => Promise<string> {
    return async (raw) => {
        const handler = (part.calls ?? [])
            .map((bound) => bound(machine))
            .find((one) => one.meta().name === 'machinefile.apply');
        try {
            await handler?.invoke(given(background()), raw);
            return '';
        } catch (error) {
            return fails(error);
        }
    };
}

async function applying(
    machine: Machine,
    ...args: readonly string[]
): Promise<readonly [number, string, string]> {
    return await machine.command(
        'machinefile',
        'apply',
        ...(machine.name() === thisMac ? [] : ['--on', machine.name()]),
        'Machinefile',
        ...args,
    );
}

async function recorded(
    machine: Machine,
): Promise<readonly (readonly [string, Readonly<Record<string, unknown>>])[]> {
    const kept = await historyOf(record, background(), machine, applies);
    return kept.map((one) => [one.file, one.keys] as const);
}

describe('remove', () => {
    afterEach(settled);

    test('a removal preview fits at exactly 4096 code points including the heading', async () => {
        // Given - a non-BMP character counts once in each of the two occurrences
        const word = '🟢'.repeat(2014);
        const project = await projectOf({ Machinefile: `words: [${word}]\n` });
        const dev = machineOf('dev', compose(project.files, [words], undefined));
        const args = ['--remove', '--confirm', 'dev'];
        const preview = refusedOf(await applying(dev, ...args));
        // Then - the exact limit fits and one longer word does not
        expect(preview.slice('machinefile.unseen: '.length).match(/./gu)).toHaveLength(4096);
        expect(preview.endsWith(`(say ${word})`)).toBe(true);
        project.lay('Machinefile', `words: [${word}x]\n`);
        expect(refusedOf(await applying(dev, ...args))).toBe('machinefile.preview-too-large');
    });

    test('an oversized removal neither offers a digest nor accepts the previous digest', async () => {
        // Given - a recorded item to remove after a long addition and the former digest
        const project = await projectOf({ Machinefile: 'words: [old]\n' });
        const dev = machineOf('dev', compose(project.files, [words], undefined));
        const first = shownDigest(refusedOf(await applying(dev, '--yes')));
        await applying(dev, '--yes', '--seen', first);
        project.lay('Machinefile', `words: [${'large-'.repeat(400)}]\n`);
        const before = dev.ran.length;
        const args = ['--remove', '--confirm', 'dev'];
        const preview = refusedOf(await applying(dev, ...args));
        const retry = refusedOf(await applying(dev, ...args, '--seen', 'b85229204cc098a0'));

        // Then - neither request receives a digest or runs a step
        expect([preview, retry, dev.ran.length - before]).toStrictEqual([
            'machinefile.preview-too-large',
            'machinefile.preview-too-large',
            0,
        ]);
    });

    test('testAKeyRemovesOnlyWhatTheRecordLists: a key that answers a removal of a word no apply said has nothing taken back', async () => {
        // Given - a machine that applied a file whose key lists one word, then the file lists none
        const project = await projectOf({ Machinefile: 'grabby: [hello]\n' });
        const dev = machineOf('dev', compose(project.files, [grabby], undefined));
        const shown = refusedOf(await applying(dev, '--yes'));
        const [first] = await applying(dev, '--yes', '--seen', shownDigest(shown));
        project.lay('Machinefile', 'grabby: []\n');
        const before = dev.ran.length;

        // When - it is asked to remove, its plan read, then given back
        const removal = refusedOf(await applying(dev, '--remove', '--confirm', 'dev'));
        const [removed] = await applying(
            dev,
            '--remove',
            '--confirm',
            'dev',
            '--seen',
            shownDigest(removal),
        );

        // Then - the plan names no word no apply said, and only the recorded word is taken back
        expect([first, removal.includes('stranger'), removed, dev.ran.slice(before)]).toStrictEqual(
            [0, false, 0, ['say unsaid-hello']],
        );
    });

    test('testARemovalIsBoundedByTheRecordAndAsksTheMachinesName: a yes alone removes nothing, the name typed again takes back what the record lists', async () => {
        // Given - a machine that applied two words, then a file that lists one of them
        const project = await projectOf({ Machinefile: 'words: [hello, there]\n' });
        const part = compose(project.files, [words], undefined);
        const dev = machineOf('dev', part);
        const shown = refusedOf(await applying(dev, '--yes'));
        const [first] = await applying(dev, '--seen', shownDigest(shown), '--yes');
        project.lay('Machinefile', 'words: [hello]\n');
        const before = dev.ran.length;

        // When - it is asked to remove with a yes alone, with no word, with another name, from another surface
        const yesAlone = await applying(dev, '--remove', '--yes');
        const noWord = await applying(dev, '--remove');
        const another = await applying(dev, '--remove', '--confirm', 'lab');
        const surface = await confirmedYes(
            part,
            dev,
        )('{"machinefile":"Machinefile","remove":"true","seen":"0000000000000000"}');
        const ranUnconfirmed = dev.ran.slice(before);

        // Then - each is refused and nothing runs
        expect([
            first,
            yesAlone[0],
            yesAlone[2].startsWith('command.bad-usage'),
            noWord[0],
            noWord[2].startsWith('machinefile.unseen: '),
            surface.startsWith('confirmation.name-needed'),
            ranUnconfirmed,
        ]).toStrictEqual([0, 2, true, 2, true, true, []]);
        expect(another).toStrictEqual([
            2,
            '',
            'confirmation.mismatch: lab, where the command acts on dev',
        ]);

        // When - the machine's name is typed again, its plan read and given back, then asked again
        const removing = ['--remove', '--confirm', 'dev'];
        const removal = refusedOf(await applying(dev, ...removing));
        const [removed] = await applying(dev, ...removing, '--seen', shownDigest(removal));
        const again = refusedOf(await applying(dev, ...removing));

        // Then - the plan says the word kept and the word taken back, only those run, and nothing is taken back twice
        expect([
            removal.startsWith('machinefile.unseen: '),
            removal.endsWith(
                'words: say hello (say hello); words, taken back: take back there (say unsaid-there)',
            ),
            removed,
            dev.ran.slice(before),
            again.includes('taken back'),
        ]).toStrictEqual([true, true, 0, ['say hello', 'say unsaid-there'], false]);

        // When - a machine no apply touched is asked to remove
        const lab = machineOf('lab', part);
        project.lay('Machinefile', 'words: []\n');
        const empty = refusedOf(await applying(lab, '--remove', '--confirm', 'lab'));

        // Then - it has nothing taken back, whatever it holds
        expect([empty.endsWith('on lab: nothing to do'), lab.ran]).toStrictEqual([true, []]);
    });

    test(
        'testARemovalOnThisMacIsConfirmedByItsName: the name its first run gave it, or This Mac, and no other (E2E-FIX-A #12)',
        confirmRemoval,
    );

    test('testAFailedStepStopsItsKeyAndTheRestGoesOn: the key that failed is not recorded, the others are', async () => {
        // Given - a file whose first key fails at its first step
        const project = await projectOf({ Machinefile: 'chores: shout\nwords: [hi]\n' });
        const dev = machineOf('dev', compose(project.files, [chores, words], undefined));
        const shown = refusedOf(await applying(dev, '--yes'));

        // When - its plan is applied
        const failed = await applying(dev, '--yes', '--seen', shownDigest(shown));
        const kept = await recorded(dev);

        // Then - the step after the failed one waits, the other key goes on and is recorded alone
        expect(failed).toStrictEqual([
            1,
            '',
            'machinefile.step-failed: dev: chores: say shout (exit 1): say: a word is said, never shouted; chores: 1 step(s) after it not run; 1 other step(s) ran',
        ]);
        expect(dev.ran).toStrictEqual(['say shout', 'say hi']);
        expect(kept).toStrictEqual([['Machinefile', { words: ['hi'] }]]);
    });

    test.each([
        ['', [{ key: 'words', does: 'say hi', run: 'say hi' }], undefined],
        ['apply', [{ key: 'words', does: 'say hi', run: 'say hi' }], undefined],
        ['image', [{ key: 'baked', does: 'bake crust', run: 'say crust' }], 'image'],
        ['boot', [], 'boot'],
    ])('testAPlanReadsOnePhase: the plan of phase "%s"', async (phase, want, named) => {
        // Given - a file with a key baked in an image and a key of apply
        const project = await projectOf({ Machinefile: 'baked: crust\nwords: [hi]\n' });
        const dev = machineOf('dev', compose(project.files, [imaged, words], undefined));

        // When - its plan is read for one phase
        const [exit, answered] = await dev.command(
            'machinefile',
            'plan',
            '--on',
            'dev',
            'Machinefile',
            ...(phase === '' ? [] : ['--phase', phase]),
        );

        // Then - it holds the keys of that phase alone
        expect([exit, strict(answered, plan).steps, strict(answered, plan).phase]).toStrictEqual([
            0,
            want,
            named,
        ]);
    });

    test('an image build carries out the image phase of a file at once: its plan read and run, nothing of another phase', async () => {
        // Given - a file with a key baked in an image and a key of apply, and a build that opens `dev`
        const project = await projectOf({ 'machines/dev.yaml': 'baked: crust\nwords: [hi]\n' });
        const keys = [imaged, words];
        const dev = machineOf('dev', compose(project.files, keys, undefined));
        const bake = baked({
            keys,
            library: undefined,
            open: async () => await Promise.resolve(dev),
            project: project.files,
            root: undefined,
        });

        // When - the build bakes the file into `dev`
        await bake(background(), 'dev', 'machines/dev.yaml');

        // Then - the step of the image phase ran alone, and nothing asked a digest
        expect(dev.ran).toStrictEqual(['say crust']);
    });
});

async function confirmRemoval(): Promise<void> {
    const project = await projectOf({ Machinefile: 'words: [hello]\n' });
    const mac = machineOf(thisMac, compose(project.files, [words], undefined)).called('macbook');

    const missing = await applying(mac, '--remove');
    const other = await applying(mac, '--remove', '--confirm', 'lab');
    const itself = refusedOf(await applying(mac, '--remove', '--confirm', thisMac));
    const shown = refusedOf(await applying(mac, '--remove', '--confirm', 'macbook'));
    const [ran] = await applying(
        mac,
        '--remove',
        '--confirm',
        'macbook',
        '--seen',
        shownDigest(shown),
    );

    expect(missing[2]).toBe(itself);
    expect(itself).toContain(' on This Mac: ');
    expect([other, itself.split(':')[0], shown.split(':')[0]]).toStrictEqual([
        [2, '', 'confirmation.mismatch: lab, where the command acts on macbook'],
        'machinefile.unseen',
        'machinefile.unseen',
    ]);
    expect([ran, mac.ran]).toStrictEqual([0, ['say hello']]);
}
