import { missing } from '../../../double/src/asked.ts';
import { memoryPackageData } from '../../../double/src/data.ts';
import { settled } from '../../../double/src/settle.ts';

const starters = ['sh', 'env', 'su', 'doas'];

describe('starters', () => {
    afterEach(settled);

    test('a case of a shell, or of a program that runs any other, is refused whatever it says', () => {
        // Given - a package that holds a case of each, and a guest with nothing missing
        const words = 'env:\n    - HOME=$WORKDIR\nruns:\n    - command: -c true\n      exit: 0\n';
        const paths = starters.map((program) => `programs/${program}/cases/any.spec.yaml`);
        const data = memoryPackageData(
            Object.fromEntries(paths.map((path) => [path, `description: any\n${words}`])),
            'four starters',
        );
        const refused = missing(data, {
            administrator: false,
            committed: true,
            has: () => true,
            left: [],
            listens: 'anywhere',
            locks: false,
            made: 'a container of the run',
            marker: undefined,
            request: paths.join('\n'),
            system: 'ubuntu-24.04',
        });

        // Then - each is refused by its program
        expect(refused).toStrictEqual(
            starters.map(
                (program, at) =>
                    `case: ${paths[at] ?? ''} asks ${program}, which starts any other program`,
            ),
        );
    });
});
