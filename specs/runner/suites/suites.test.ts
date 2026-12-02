import { graphOf } from '../__setup__/inputs.ts';
import { repository } from '../__setup__/repository.ts';
import type { Repository } from '../__setup__/repository.ts';
import { suitesOf } from '../__setup__/suites.ts';
import { treeOf } from '../__setup__/tree.ts';

const made: Repository[] = [];

afterEach(() => {
    for (const repo of made.splice(0)) {
        repo.remove();
    }
});

describe('suites', () => {
    test('has a suite for each brick that bun tests, and none for a brick with no test or only vitest members', () => {
        // Given - a brick with a test, one with none, and one whose only tests are a package member's
        const repo = repository({
            'core/a/__tests__/a.test.ts': 'export {};\n',
            'core/a/brick.yaml': 'brick: a\n',
            'core/b/brick.yaml': 'brick: b\n',
            'core/c/brick.yaml': 'brick: c\n',
            'core/c/package/src/c.test.ts': 'export {};\n',
        });
        made.push(repo);
        const tree = treeOf(repo.root);

        // When - the suites of the tree are listed
        const ids = suitesOf(tree, [...graphOf(repo.root, tree).needs.keys()]).map((one) => one.id);

        // Then - the first holds a suite of its own, ahead of the suites with no brick
        expect(ids.slice(0, 2)).toStrictEqual(['brick/core/a', 'lint']);
    });
});
