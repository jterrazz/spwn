import { imageFiles, libraryName } from '@spwn/core';
import { realKernel } from '@spwn/core/engine/system';
import { Program } from '@spwn/core/kernel/command/command';
import { placedWords } from '@spwn/core/kernel/command/placed';
import { declared } from '@spwn/engine/declared';
import { describe, expect, test } from 'vitest';

import { placing } from '../../../application/command/placed.ts';

const recipes = { imageFiles, libraryName };

describe('placed', () => {
    // invariant: a path the owner types is sent absolute, from the folder he stands in and his home, so the engine
    // reads the file he named; a Library name, a place of a machine, an absolute path and nothing are sent as typed.
    test.each([
        ['Machinefile', '/u/p/Machinefile'],
        ['./Machinefile', '/u/p/Machinefile'],
        ['../x/dev.yaml', '/u/x/dev.yaml'],
        ['machines/dev.yaml', '/u/p/machines/dev.yaml'],
        ['~/imp/machinefile.yaml', '/home/o/imp/machinefile.yaml'],
        ['~', '/home/o'],
        ['/etc/Machinefile', '/etc/Machinefile'],
        ['@spwn/base', '@spwn/base'],
        ['laptop', 'laptop'],
        ['dev:/tmp/x', 'dev:/tmp/x'],
        ['', ''],
    ])('%s is sent as %s', relativePath);

    test('only inputs that take a Library name preserve it', libraryInputs);

    test(
        'every input a command declares for a file or a folder of this Mac is sent absolute',
        everyPath,
    );

    test('with no home, ~ is sent as typed', missingHome);
});

function relativePath(typed: string, sent: string): void {
    // Given - a path typed from /u/p with /home/o as the user home
    const place = placing('/u/p', '/home/o', recipes);

    const placed = place(typed, 'machinefile.plan');

    // Then - the Machinefile plan receives the path for this form of input
    expect(placed).toBe(sent);
}

function missingHome(): void {
    // Given - an import beginning with a tilde and no home directory
    const place = placing('/u/p', undefined, recipes);

    const placed = place('~/x', 'plugins.import');

    // Then - the unresolved path reaches the importer unchanged
    expect(placed).toBe('~/x');
}

const calls = declared(
    realKernel(() => {
        throw new Error('the proof ends no process');
    }),
);

// value: the inputs whose help says a file, a folder or a path that no folder the owner stands in places, and why.
const elsewhere = {
    'engine.doctor path': 'the folders a terminal searches, each absolute already',
    'library.change name': 'the name of a file of the Library',
    'library.copy name': 'the name of a file of the Library',
    'library.copy new-name': 'the name of a file of the Library',
    'library.edit name': 'the name of a file of the Library',
    'library.new kind': 'the kind of a new file',
    'library.new name': 'the name of a new file',
    'library.new seen': 'the digest of a plan',
    'machinefile.explain key': 'a path inside a Machinefile',
    'machines.create mount': 'folders by their path from the home',
    'sources.add folder': 'a folder inside the repository',
    'sources.add name': 'the name of a source',
    'sources.open name': 'the name of a source',
    'storage.free folder': 'the word typed for the one folder it empties',
    'storage.move plugin': 'the name of a plugin',
};

// invariant: the declared commands are read, so a new input that names a file and is not declared `path` fails here.
function everyPath(): void {
    // Given - the declared command inputs and the exceptions for paths on other machines
    const place = placing('/u/p', '/home/o', recipes);
    const metas = calls.map((call) => call.meta());

    // When - place the same file against the command catalogue
    const untold = metas.flatMap((meta) =>
        meta.inputs
            .filter((one) => !one.switch && /\b(?:file|folder|path)s?\b/u.test(one.help))
            .filter((one) => meta.declared[one.name]?.path !== true)
            .map((one) => `${meta.name} ${one.name}`),
    );
    const sent = metas
        .filter((meta) => meta.name !== 'images.build')
        .flatMap((meta) => {
            const taken = meta.inputs.filter((one) => one.argument && !one.on);
            const how = { named: 0, place, switches: new Set<string>() };
            return meta.inputs
                .filter((one) => meta.declared[one.name]?.path === true)
                .map((one) => {
                    const words = one.argument
                        ? [...taken.slice(0, taken.indexOf(one)).map(() => 'x'), 'x.yaml']
                        : [`--${one.name}=x.yaml`];
                    return `${meta.name} ${placedWords(words, meta, how).at(-1) ?? ''}`;
                });
        });

    // Then - local paths become absolute in both positional arguments and options
    expect(untold.toSorted()).toStrictEqual(Object.keys(elsewhere));
    expect(sent).toContain('machines.create --from=/u/p/x.yaml');
    expect(sent).toContain('machinefile.preview /u/p/x.yaml');
    expect(sent.filter((words) => !words.includes('/u/p/x.yaml'))).toStrictEqual([]);
}

function libraryInputs(): void {
    // Given - an import path and Library names that can also be relative paths
    const program = new Program({ calls, name: 'spwn' });
    const place = placing('/u/p', '/home/o', recipes);

    // Then - only file arguments are rooted at the project and accepted Library names keep their spelling
    expect(
        program.placed(['images', 'build', 'kit', '@studio/base', 'machines/dev.yaml'], place),
    ).toStrictEqual([
        'images',
        'build',
        'kit',
        '@studio/base',
        'project:%2Fu%2Fp/machines/dev.yaml',
    ]);
    expect(program.placed(['plugins', 'import', 'imp'], place)).toStrictEqual([
        'plugins',
        'import',
        '/u/p/imp',
    ]);
    expect(program.placed(['machinefile', 'plan', 'imp'], place)).toStrictEqual([
        'machinefile',
        'plan',
        'imp',
    ]);
    const words = ['@spwn/developer', 'dev'].flatMap((name) => [
        ['library', 'validate', name],
        ['machinefile', 'preview', name],
        ['machines', 'create', 'demo', '--from', name],
    ]);
    expect(words.map((typed) => program.placed([...typed], place))).toStrictEqual(words);
    expect(program.placed(['machinefile', 'explain', '--file=imp'], place)).toStrictEqual([
        'machinefile',
        'explain',
        '--file=imp',
    ]);
}
