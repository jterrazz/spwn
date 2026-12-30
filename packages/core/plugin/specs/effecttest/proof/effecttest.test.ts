import { settled } from '@spwn/test/double';

import { writesUnknown } from '../../../../kernel/step/step.ts';
import {
    editor,
    editorManifest,
    global,
    places,
    setEditor,
    unsetEditor,
    unsetPager,
} from '../../../__tests__/effecttest/proof/effects.ts';
import { check, run, vouched } from '../../../__tests__/effecttest/proof/effecttest.ts';
import { Effect, writes } from '../../../plugin.ts';

const identified = 'include.path=.gitconfig.local, user.name=Grace, user.email=grace@example.com';
const included = 'include.path=.gitconfig.local, gpg.format=openpgp, commit.gpgsign=false';
const signed = 'gpg.format=ssh, commit.gpgsign=true';

function unproven(program: string, at: string): string {
    return `nobody has proven what \`${program}\` answers on ${at}: add a case`;
}

function pager(at: string): string {
    return `undo "vi", step 2 (page with the default): ${unproven('git config --global --unset-all core.pager', at)}`;
}

describe('effecttest', () => {
    afterEach(settled);

    test('testAnEffectWhoseUndoTakesBackWhatItSetIsProved', () => {
        // Given - an effect that sets the editor and unsets it
        const given = editor([setEditor], unsetEditor);

        // Then - it is proved, with nothing said
        expect(check(given, 'vi')).toStrictEqual([]);
    });

    // invariant: a fake system takes no input, so a step that is handed one is never proved as if it had none.
    test('an effect whose step is handed an input is not proved on a fake system', () => {
        // Given - the effect proved above, its step handed a text
        const given = editor([setEditor.handed('vi')], unsetEditor);

        // Then - on every ground the set requires a real shell and its undo has no proof
        expect(check(given, 'vi')).toStrictEqual(
            places.flatMap((where) => {
                const system = where.startsWith('macos') ? 'macos' : 'ubuntu-24.04';
                const undo = unproven('git config --global --unset-all core.editor', system);
                return [
                    `git-editor on ${where}: set "vi", step 1 (open vi): it is handed an input, which no fake system takes: prove it on a real shell`,
                    `git-editor on ${where}: undo "vi", step 1 (open the default): ${undo}`,
                ];
            }),
        );
    });

    test('testAnEffectThatLeavesAKeyBehindIsRefusedOnEachSystem', () => {
        // Given - an effect that also sets a pager, which its undo leaves
        const setPager = global(
            'page with less',
            'git',
            'config',
            '--global',
            'core.pager',
            'less',
        );

        // Then - each system and each ground says what it was left with, where it had what
        expect(check(editor([setEditor, setPager], unsetEditor), 'vi')).toStrictEqual([
            'git-editor on ubuntu-24.04: set "vi" then undo leaves git: core.pager=less, where a fresh machine had git: nothing',
            `git-editor on ubuntu-24.04, on the ground git/identified: set "vi" then undo leaves git: ${identified}, core.pager=less, where it had git: ${identified}`,
            `git-editor on ubuntu-24.04, on the ground git/included: set "vi" then undo leaves git: ${included}, core.pager=less, where it had git: ${included}`,
            `git-editor on ubuntu-24.04, on the ground git/signed: set "vi" then undo leaves git: ${signed}, core.pager=less, where it had git: ${signed}`,
            'git-editor on macos: set "vi" then undo leaves git: core.pager=less, where a fresh machine had git: nothing',
            `git-editor on macos, on the ground git/identified: set "vi" then undo leaves git: ${identified}, core.pager=less, where it had git: ${identified}`,
            `git-editor on macos, on the ground git/included: set "vi" then undo leaves git: ${included}, core.pager=less, where it had git: ${included}`,
            `git-editor on macos, on the ground git/signed: set "vi" then undo leaves git: ${signed}, core.pager=less, where it had git: ${signed}`,
        ]);
    });

    test('testAnUndoThatTakesWhatTheMachineAlreadyHeldIsRefusedOnThatGround', () => {
        // Given - an effect that signs, whose undo unsets what a machine may already hold
        const signing = new Effect({
            name: 'git-signing',
            set: () => [
                global('sign with ssh', 'git', 'config', '--global', 'gpg.format', 'ssh'),
                global('sign every commit', 'git', 'config', '--global', 'commit.gpgsign', 'true'),
            ],
            summary: 'Whether the machine signs its commits.',
            undo: [
                global(
                    'sign as git does by default',
                    'git',
                    'config',
                    '--global',
                    '--unset-all',
                    'commit.gpgsign',
                ),
                global(
                    'sign with the default format',
                    'git',
                    'config',
                    '--global',
                    '--unset-all',
                    'gpg.format',
                ),
            ],
        });

        // Then - the grounds that held a key are refused, system by system
        expect(check(signing, 'on')).toStrictEqual([
            `git-signing on ubuntu-24.04, on the ground git/included: set "on" then undo leaves git: include.path=.gitconfig.local, where it had git: ${included}`,
            `git-signing on ubuntu-24.04, on the ground git/signed: set "on" then undo leaves git: nothing, where it had git: ${signed}`,
            `git-signing on macos, on the ground git/included: set "on" then undo leaves git: include.path=.gitconfig.local, where it had git: ${included}`,
            `git-signing on macos, on the ground git/signed: set "on" then undo leaves git: nothing, where it had git: ${signed}`,
        ]);
    });

    test('testAnUndoThatLeavesAFileGitNoLongerReadsIsRefused', () => {
        // Given - an effect whose file is read by no key once the undo has run
        const own = '.config/git/spwn-signing';
        const signing = new Effect({
            name: 'git-signing',
            set: () => [
                writes('make its folder', ['mkdir', '-p', '.config/git']),
                writes(
                    'sign every commit',
                    ['git', 'config', '--file', own, 'commit.gpgsign', 'true'],
                    own,
                ),
                global(
                    'read the signing',
                    'git',
                    'config',
                    '--global',
                    '--add',
                    'include.path',
                    own,
                ),
            ],
            summary: 'Whether the machine signs its commits.',
            undo: [
                global(
                    'stop reading the signing',
                    'git',
                    'config',
                    '--global',
                    '--fixed-value',
                    '--unset-all',
                    'include.path',
                    own,
                ),
            ],
        });

        // Then - the file is named, by its place in the home of each system
        expect(check(signing, 'on')).toStrictEqual(
            places.map((where) => {
                const home = where.startsWith('macos') ? '/Users/admin' : '/home/admin';
                return `git-signing on ${where}: set "on" then undo leaves the file ${home}/${own}, which was not there`;
            }),
        );
    });

    // invariant: the files a value and its undo change are a part of those their steps say: one that writes a file of
    // its own and says another is refused for it, once per system and ground, though its undo takes everything back;
    // said, it is proved.
    test('testAFileNoStepOfTheEffectSaysIsRefused', () => {
        // Given - an effect that writes a file of its own, and says it or another
        const own = '.config/git/spwn-editor';
        const writing = (says: string): Effect =>
            new Effect({
                name: 'git-editor',
                set: () => [
                    writes('make its folder', ['mkdir', '-p', '.config/git']),
                    writes('open vi', ['git', 'config', '--file', own, 'core.editor', 'vi'], says),
                ],
                summary: 'The editor git opens.',
                undo: [writes('remove its file', ['rm', '-f', own], says)],
            });
        const where = [
            ...places.slice(0, 4),
            'ubuntu-24.04, on the ground rm/held',
            ...places.slice(4),
            'macos, on the ground rm/held',
        ];

        // Then - the file said by none is refused on each, and the file said is proved
        expect(check(writing('.gitconfig'), 'vi')).toStrictEqual(
            where.map(
                (one) =>
                    `git-editor on ${one}: set "vi" or its undo changes the file ${own}, which the effect does not declare`,
            ),
        );
        expect(check(writing(own), 'vi')).toStrictEqual([]);
    });

    // invariant: a step of an effect that cannot say its writes is refused before anything runs, with its place.
    test('testAStepOfAnEffectThatCannotSayItsWritesIsRefused', () => {
        // Given - an effect one of whose steps cannot say what it writes
        const blind = writesUnknown(
            'run a script',
            ['git', 'config', '--global', 'core.editor', 'vi'],
            'a script',
        );
        const says =
            'step 2 (run a script): it cannot say what it writes (a script), and a step of an effect says every file it changes';

        // Then - it is refused on each system, before a machine is booted
        expect(check(editor([setEditor, blind], unsetEditor), 'vi')).toStrictEqual([
            `git-editor on ubuntu-24.04: set "vi", ${says}`,
            `git-editor on macos: set "vi", ${says}`,
        ]);
    });

    // invariant: a set killed after a step and set again must leave the machine as one whole set does, so the undo
    // that follows takes it back whole; a set whose step adds what is already there does not.
    test('testASetStoppedPartWayThatTheNextDoesNotFinishIsRefused', () => {
        // Given - an effect whose first step adds a path that a second set adds again
        const adding = editor(
            [
                global(
                    'read its own file',
                    'git',
                    'config',
                    '--global',
                    '--add',
                    'include.path',
                    '.config/git/spwn-editor',
                ),
                setEditor,
            ],
            unsetEditor,
            global(
                'stop reading its own file',
                'git',
                'config',
                '--global',
                '--fixed-value',
                '--unset-all',
                'include.path',
                '.config/git/spwn-editor',
            ),
        );
        const got = check(adding, 'vi');
        const twice =
            'include.path=.config/git/spwn-editor, include.path=.config/git/spwn-editor, core.editor=vi';
        const once = 'include.path=.config/git/spwn-editor, core.editor=vi';

        // Then - six findings, the first of them said for the first system
        expect([got.length, got[0]]).toStrictEqual([
            8,
            `git-editor on ubuntu-24.04: set "vi" stopped after step 1 then set again leaves git: ${twice}, where a whole set leaves git: ${once}`,
        ]);
    });

    test('testAStepThatFailsAndAValueRefusedAreSaid', () => {
        // Given - an effect whose undo runs a step no case proved, and a value it does not take
        const got = check(editor([setEditor], unsetEditor, unsetPager), 'vi', 'emacs');

        // Then - each system says the step, then the value it refuses
        expect(got).toStrictEqual([
            `git-editor on ubuntu-24.04: ${pager('ubuntu-24.04')}`,
            `git-editor on ubuntu-24.04, on the ground git/identified: ${pager('ubuntu-24.04')}`,
            `git-editor on ubuntu-24.04, on the ground git/included: ${pager('ubuntu-24.04')}`,
            `git-editor on ubuntu-24.04, on the ground git/signed: ${pager('ubuntu-24.04')}`,
            'git-editor on ubuntu-24.04: "emacs" is refused: it is `vi`',
            `git-editor on macos: ${pager('macos')}`,
            `git-editor on macos, on the ground git/identified: ${pager('macos')}`,
            `git-editor on macos, on the ground git/included: ${pager('macos')}`,
            `git-editor on macos, on the ground git/signed: ${pager('macos')}`,
            'git-editor on macos: "emacs" is refused: it is `vi`',
        ]);
    });

    test('testAManifestRunsEachEffectItSaysWithEachValueItTakes', () => {
        // Given - the manifest of the editor, and an effect whose undo is a step no case proved
        const whole = [editor([setEditor], unsetEditor)];
        const leaving = [editor([setEditor], unsetPager)];
        const unset = 'git config --global --unset-all core.pager';
        const said = (where: string, at: string, left: string, had: string): string[] => [
            `git-editor on ${where}: undo "vi", step 1 (page with the default): ${unproven(unset, at)}`,
            `git-editor on ${where}: set "vi" then undo leaves git: ${left}, where ${had}`,
        ];
        const fresh = 'a fresh machine had git: nothing';
        const ground = (where: string, system: string, held: string): string[] =>
            said(
                `${system}, on the ground ${where}`,
                system,
                `${held}, core.editor=vi`,
                `it had git: ${held}`,
            );

        // Then - the whole one is run with no finding, one with no name says it, and the one that leaves a key says each
        expect(run(whole)(editorManifest)).toBeUndefined();
        expect(run([])(editorManifest)?.message).toBe(
            'the setting git-editor has an effect, and no effect has its name',
        );
        expect(run(leaving)(editorManifest)?.message).toBe(
            [
                ...said('ubuntu-24.04', 'ubuntu-24.04', 'core.editor=vi', fresh),
                ...ground('git/identified', 'ubuntu-24.04', identified),
                ...ground('git/included', 'ubuntu-24.04', included),
                ...ground('git/signed', 'ubuntu-24.04', signed),
                ...said('macos', 'macos', 'core.editor=vi', fresh),
                ...ground('git/identified', 'macos', identified),
                ...ground('git/included', 'macos', included),
                ...ground('git/signed', 'macos', signed),
            ].join('; '),
        );
    });

    test('testAStepThatExitsOtherThanZeroIsSaidWithItsExit', () => {
        // Given - an effect whose second step sets a key that has no section
        const sectionless = global('page with less', 'git', 'config', '--global', 'pager', 'less');

        // Then - each system and ground says the exit
        expect(check(editor([setEditor, sectionless], unsetEditor), 'vi')).toStrictEqual(
            places.map(
                (where) =>
                    `git-editor on ${where}: set "vi", step 2 (page with less): \`git config --global pager less\` exits 2`,
            ),
        );
    });

    test('testAStepNoClaimCoversIsSaidInItsWords', () => {
        // Given - an effect whose second step lists the configuration, which no case proved
        const listed = writes('list them', ['git', 'config', '--list']);

        // Then - each system and ground says nobody has proven it
        expect(check(editor([setEditor, listed], unsetEditor), 'vi')).toStrictEqual(
            places.map(
                (where) =>
                    `git-editor on ${where}: set "vi", step 2 (list them): ${unproven('git config --list', where.startsWith('macos') ? 'macos' : 'ubuntu-24.04')}`,
            ),
        );
    });

    // invariant: a step that claims root is an admin step only under a manifest whose app says `sudo: true`; under any
    // other, the manifest is refused with the step named.
    test('testAStepThatClaimsRootWithoutNeedsSudoIsRefused', () => {
        // Given - an effect whose step claims root, under the manifest of the editor and under one that needs sudo
        const climbing = writes(
            'open vi as root',
            ['git', 'config', '--system', 'core.editor', 'vi'],
            '/etc/gitconfig',
        ).asRoot();
        const given = editor([climbing], unsetEditor);
        const needing = { app: { sudo: true, 'installed-if': { command: 'editor' } } };

        // Then - the manifest is refused with the step named, and the one that needs sudo is not
        expect(
            run([given])(editorManifest)?.message.startsWith(
                'git-editor: set "vi", step 1 (open vi as root) claims root, and the manifest does not say it needs the rights of an administrator',
            ),
        ).toBe(true);
        expect(vouched(needing, given, 'vi')).toStrictEqual([]);
    });
});
