import { repeats } from './__setup__/restated.ts';

const file = '@fleet/base';
const unknown =
    'nothing in this build owns that key, so the whole file is refused and nothing was planned';
const rejected = 'the owner of the key did not accept what the file declares under it';

function refused(why: string) {
    return { exit: 2, stderr: `${why}\n  repair: read it again\n`, stdout: '' };
}

function compareRefusals(): void {
    const checked = refused(
        `invalid: ${file}: accounts: ${unknown}; ${file}: plugins: missing tool`,
    );
    expect([
        repeats(file, checked, refused(`${unknown}: accounts`)),
        repeats(file, checked, refused(`${rejected}: plugins: missing tool`)),
        repeats(file, checked, refused(`${unknown}: folders`)),
        repeats(file, checked, refused(`${rejected}: plugins: missing too`)),
        repeats(file, checked, refused('engine lost')),
        repeats('@fleet/other', checked, refused(`${unknown}: accounts`)),
        repeats(file, checked, { exit: 0, stdout: '', stderr: '' }),
    ]).toStrictEqual([true, true, false, false, false, false, false]);
}

describe('restated', () => {
    test('only the same key and diagnostic for the same file count once', compareRefusals);
});
