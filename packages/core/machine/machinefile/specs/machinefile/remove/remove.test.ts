import { settled } from '@spwn/test/double';

import type { Machine } from '../../../../../engine/__tests__/extensiontest/machine.adapter.ts';
import { historyOf } from '../../../../../extension/bind.ts';
import type { Extension } from '../../../../../extension/extension.ts';
import { thisMac } from '../../../../../extension/machine.ts';
import { strict } from '../../../../../extension/strict.ts';
import { given } from '../../../../../kernel/confirmation/confirmation.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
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
} from '../../../__tests__/machinefile/proofs.ts';
import { baked, compose } from '../../../composition.ts';
import { applies, plan, record } from '../../../contract/documents.ts';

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

async function shortenedFile(): Promise<{ before: number; dev: Machine; part: Extension }> {
    const project = await projectOf({ Machinefile: 'words: [hello, there]\n' });
    const part = compose(project.files, [words], undefined);
    const dev = machineOf('dev', part);
    const shown = refusedOf(await applying(dev, '--yes'));
    const [exit, , error] = await applying(dev, '--seen', shownDigest(shown), '--yes');
    if (exit !== 0) {
        throw new Error(error);
    }
    project.lay('Machinefile', 'words: [hello]\n');
    return { before: dev.ran.length, dev, part };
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

    test('testARemovalIsBoundedByTheRecordAndAsksTheMachinesName: a yes alone removes nothing', async () => {
        // Given - dev applied two words and its Machinefile now lists only hello
        const { before, dev, part } = await shortenedFile();

        // When - the caller tries yes, no name, a different name, and consent from another surface
        const yesAlone = await applying(dev, '--remove', '--yes');
        const noWord = await applying(dev, '--remove');
        const another = await applying(dev, '--remove', '--confirm', 'lab');
        const surface = await confirmedYes(
            part,
            dev,
        )('{"machinefile":"Machinefile","remove":"true","seen":"0000000000000000"}');

        // Then - each refusal names the missing consent and the record stays untouched
        expect(yesAlone).toStrictEqual([
            2,
            '',
            'command.bad-usage: --yes is not an option here. Usage: spwn machinefile apply [<machinefile>] [--on <machine>] [--only <only>] [--phase <phase>] [--remove] [--seen <seen>] [--plan] [--yes | --remove --confirm <machine>] [--json]',
        ]);
        expect(noWord).toStrictEqual([
            2,
            '',
            'machinefile.unseen: 61f35879160d5506, the plan of Machinefile on dev: words: say hello (say hello); words, taken back: take back there (say unsaid-there)',
        ]);
        expect(another).toStrictEqual([
            2,
            '',
            'confirmation.mismatch: lab, where the command acts on dev',
        ]);
        expect(surface).toBe(
            'confirmation.name-needed: the machine is changed by the plan 0000000000000000 of Machinefile, what Spwn installed for it that it no longer lists taken back, and by nothing else',
        );
        expect([dev.ran.slice(before), await recorded(dev)]).toStrictEqual([
            [],
            [['Machinefile', { words: ['hello', 'there'] }]],
        ]);
    });

    test('a confirmed removal updates the record and a fresh preview never removes the word twice', async () => {
        // Given - only there has disappeared from the file applied to dev
        const { before, dev } = await shortenedFile();
        const removing = ['--remove', '--confirm', 'dev'];

        // When - the owner reads the plan, confirms its digest and asks what remains
        const preview = await applying(dev, ...removing);
        const [exit, , error] = await applying(
            dev,
            ...removing,
            '--seen',
            shownDigest(refusedOf(preview)),
        );
        const again = await applying(dev, ...removing);

        // Then - the next plan has a new digest and only the kept word remains on record
        expect(preview).toStrictEqual([
            2,
            '',
            'machinefile.unseen: 61f35879160d5506, the plan of Machinefile on dev: words: say hello (say hello); words, taken back: take back there (say unsaid-there)',
        ]);
        expect([exit, error, dev.ran.slice(before)]).toStrictEqual([
            0,
            '',
            ['say hello', 'say unsaid-there'],
        ]);
        await expect(recorded(dev)).resolves.toStrictEqual([['Machinefile', { words: ['hello'] }]]);
        expect(again).toStrictEqual([
            2,
            '',
            'machinefile.unseen: 9fe12a17f95e11c6, the plan of Machinefile on dev: words: say hello (say hello)',
        ]);
    });

    test('a machine with no apply record has nothing to take back', async () => {
        // Given - the file lists no words and lab has never applied it
        const project = await projectOf({ Machinefile: 'words: []\n' });
        const lab = machineOf('lab', compose(project.files, [words], undefined));

        // When - the owner asks for removal on lab
        const preview = await applying(lab, '--remove', '--confirm', 'lab');

        // Then - the empty plan leaves the machine and its history alone
        expect(preview).toStrictEqual([
            2,
            '',
            'machinefile.unseen: 15cbd22486633c77, the plan of Machinefile on lab: nothing to do',
        ]);
        expect([lab.ran, await recorded(lab)]).toStrictEqual([[], []]);
    });

    test(
        'testARemovalOnThisMacIsConfirmedByItsName: the name its first run gave it, or This Mac, and no other',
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
    // Given - a reviewed removal on This Mac, named macbook during setup
    const project = await projectOf({ Machinefile: 'words: [hello]\n' });
    const mac = machineOf(thisMac, compose(project.files, [words], undefined)).called('macbook');

    // When - compare missing, wrong and valid names before applying the review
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

    // Then - the alias and stored name reach review, lab is refused and only the approved step runs
    expect(missing[2]).toBe(itself);
    expect(itself).toContain(' on This Mac: ');
    expect([other, itself.split(':')[0], shown.split(':')[0]]).toStrictEqual([
        [2, '', 'confirmation.mismatch: lab, where the command acts on macbook'],
        'machinefile.unseen',
        'machinefile.unseen',
    ]);
    expect([ran, mac.ran]).toStrictEqual([0, ['say hello']]);
}
