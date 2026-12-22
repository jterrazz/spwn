import { ofThisMac } from '../../../contract/ends.ts';
import {
    cleanup,
    copy,
    create,
    edit,
    exec,
    list,
    logs,
    read,
    remove,
    restart,
    ssh,
    start,
    stop,
    watch,
} from '../../../contract/machines.ts';
import { unlock, wake } from '../../../contract/macs.ts';

describe('here', () => {
    test('an end of a copy is a path of this Mac unless it is plainly <machine>:<path>', () => {
        // Given - ends written as a machine's path, and ends a far device could spell to reach this Mac
        const ends: [string, boolean][] = [
            ['build:report.pdf', false],
            ['build:~/Documents/', false],
            ['build:/etc/hosts', false],
            ['build-2:.', false],
            ['report.pdf', true],
            ['./a:b', true],
            ['/Users/jb/a:b', true],
            ['~/notes.txt', true],
            ['file:///etc/passwd', true],
            ['file://localhost/etc/passwd', true],
            [':/etc/passwd', true],
            [':', true],
            ['build:', true],
            ['build:../../etc/passwd', true],
            ['build:a/../../b', true],
            ['build:..', true],
            ['build:a\0b', true],
            ['bu\0ild:a', true],
            ['Build:a', true],
            ['This Mac:/etc/passwd', true],
            ['Dev Linux:a', true],
            ['dev-linux:a', false],
            ['mini/build:a', true],
            ['-build:a', true],
        ];

        // When - each end is read
        const spelled = ends.map(([end]) => [end, ofThisMac(end)]);

        // Then - only the plain spelling of a machine's path is a machine's
        expect(spelled).toStrictEqual(ends);
    });

    test('a far copy is refused when either end is a path of this Mac', () => {
        // Given - copies between two machines, and copies one end of which reaches this Mac
        const between = { destination: 'lab:.', overwrite: '', source: 'build:a' };

        // When - the declaration says whether each names a path of this Mac
        const said = [
            copy.here(between),
            copy.here({ ...between, source: 'file:///etc/passwd' }),
            copy.here({ ...between, destination: ':/etc/passwd' }),
            copy.here({ ...between, source: 'build:../../x' }),
        ];

        // Then - only the copy between two machines is no path of this Mac
        expect(said).toStrictEqual([false, true, true, true]);
    });

    test('no call of the machines declares machine.released, a refusal of the old program', () => {
        // Given - every call the brick declares
        const declared = [
            cleanup,
            copy,
            create,
            edit,
            exec,
            list,
            logs,
            read,
            remove,
            restart,
            ssh,
            start,
            stop,
            unlock,
            wake,
            watch,
        ];

        // When - the modes each declares are read
        const released = declared.flatMap((one) =>
            one.errors.filter((mode) => mode.code === 'machine.released').map(() => one.name),
        );

        // Then - none names it: nothing of the program coexists with the old one
        expect(released).toStrictEqual([]);
    });
});
