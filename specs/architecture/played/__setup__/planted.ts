import { filesOf } from '../../../__setup__/files.ts';
import { unplayed, unplayedFile } from './played.ts';

export const workflow = (
    job: string,
    started = 'pull_request:\n        branches: [main]',
): string => `on:\n    ${started}\n\njobs:\n${job}`;
const check = workflow(
    '    test:\n        runs-on: ubuntu-24.04-arm\n        steps:\n            - run: make test\n',
);

// value: a tree of one suite a job runs, and the recipe of its target.
const sound = {
    '.github/workflows/check.yaml': check,
    'packages/core/a/a.test.ts': "test('a', () => {});\n",
    [unplayedFile]: '',
};
const recipe = (target: string): string =>
    target === 'test'
        ? "bun packages/test/route/route.ts test --path-ignore-patterns='specs/left/**' ./packages/core ./specs\n"
        : '';

export function judged(added: Readonly<Record<string, string>>): readonly string[] {
    const contents = { ...sound, ...added };
    return unplayed({ files: filesOf(contents), recipe, tracked: Object.keys(contents) });
}

export const lacking = (file: string, lacks: string): string =>
    `${file}: ${lacks}: give it one, or name it in ${unplayedFile} under who runs it and why no job does`;
export const none = 'no job of .github/workflows runs it';
