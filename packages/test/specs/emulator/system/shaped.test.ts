import { packageData } from '../../../case/own.ts';
import { attestation, disagreements } from '../../../double/src/attested.ts';
import { mapTree } from '../../../double/src/case.ts';
import { macOS, ubuntu } from '../../../double/src/held-systems.ts';
import { settled } from '../../../double/src/settle.ts';
import { shapes, shapesOn, strange } from '../../__setup__/shapes.ts';

const file = 'programs/true/cases/answers.spec.yaml';
const answers =
    'description: true answers\nenv:\n    - HOME=$WORKDIR\nruns:\n    - command: ""\n      exit: 0\n';

function wrong(ledgers: Readonly<Record<string, string>>): readonly string[] {
    return disagreements(attestation(mapTree({ [file]: answers, ...ledgers })));
}

describe('shaped', () => {
    afterEach(settled);

    test('each answer listed by its shape has the comparison a real run makes, and none is made of another', () => {
        // Given - the lines of the package's own list
        const tree = mapTree(packageData().files);
        const { shaped } = attestation(tree);

        // Then - they are the comparisons, one each
        expect(shaped).toStrictEqual(Object.keys(shapes).toSorted());
    });

    test('each comparison agrees with the model itself, and tells an answer of another shape', () => {
        // Given - each answer of the two models, whole, without its last word of each line, and empty
        const told = [macOS(packageData()).boot({}), ubuntu(packageData()).boot({})].flatMap(
            (model) =>
                shapesOn(model.system.name).map(([argv, marks]) => {
                    const { stdout } = model.run(argv);
                    const cut = stdout.replaceAll(/\S+$/gmu, '');
                    return [
                        strange(marks, stdout, stdout).length,
                        strange(marks, stdout, cut).length > 0,
                        strange(marks, '', stdout).length > 0,
                    ];
                }),
        );

        // Then - the first agrees and the others do not
        expect(told).toStrictEqual(Object.keys(shapes).map(() => [0, true, true]));
    });

    test('an answer held by its shape leaves its case settled there, and no line of the other lists', () => {
        // Given - one case, its answer held by its shape on both systems, then on one alone
        const both = { 'shaped.txt': 'macos: true\nubuntu-24.04: true\n' };
        const one = {
            'pending.txt': `${file}\n`,
            'shaped.txt': 'macos: true\n',
            'unattested.txt': 'ubuntu-24.04: true\n',
        };

        // Then - the first waits on nothing, and the second on the other system
        expect([wrong(both), wrong(one)]).toStrictEqual([[], []]);
    });

    test('a line no case runs, or said twice, is a disagreement', () => {
        // Given - a list that holds the case, with a line more of each kind
        const both = 'macos: true\nubuntu-24.04: true\n';
        const why = 'which no case runs, a real run attested or a line says twice';

        // Then - the line is named
        expect([
            wrong({ 'shaped.txt': `${both}macos: uname\n` }),
            wrong({ 'shaped.txt': `${both}macos: true\n` }),
        ]).toStrictEqual([
            [`its shaped.txt says [macos: uname], ${why}`],
            [`its shaped.txt says [macos: true], ${why}`],
        ]);
    });
});
