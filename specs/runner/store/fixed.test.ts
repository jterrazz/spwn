import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { fixedKey, toolchain } from '../__setup__/facts.ts';
import { repository } from '../__setup__/repository.ts';
import type { Repository } from '../__setup__/repository.ts';
import { treeOf } from '../__setup__/tree.ts';

const made: Repository[] = [];

afterEach(() => {
    for (const repo of made.splice(0)) {
        repo.remove();
    }
});

function keyOf(repo: Repository): string {
    return fixedKey(toolchain(repo.root, treeOf(repo.root)), 'suite', ['make', 'test']);
}

describe('fixed', () => {
    test('moves with the pinned Bun, a toolchain package, the oracle and the epoch, and with nothing a suite reads', () => {
        // Given - a clone with a toolchain package, a pinned Bun, an oracle and an epoch
        const repo = repository({
            '.bun-version': '1.4.5\n',
            '.gitignore': '/.artifacts/\n',
            '__legacy__/go/go.mod': 'module spwn.sh\n',
            'core/a.ts': 'export const a = 1;\n',
            'specs/runner/epoch': '1\n',
        });
        made.push(repo);
        mkdirSync(join(repo.root, '.artifacts/packages'), { recursive: true });
        writeFileSync(join(repo.root, '.artifacts/packages/jterrazz-test-19.2.0.tgz'), 'one');
        const keys = [keyOf(repo)];

        // When - a file of the tree outside them changes, then each of them in turn
        repo.commit({ 'core/a.ts': 'export const a = 9;\n' });
        keys.push(keyOf(repo));
        repo.commit({ '.bun-version': '1.4.6\n' });
        keys.push(keyOf(repo));
        writeFileSync(join(repo.root, '.artifacts/packages/jterrazz-test-19.2.0.tgz'), 'two');
        keys.push(keyOf(repo));
        repo.commit({ '__legacy__/go/go.mod': 'module spwn.sh\n\ngo 1.27\n' });
        keys.push(keyOf(repo));
        repo.commit({ 'specs/runner/epoch': '2\n' });
        keys.push(keyOf(repo));

        // Then - the tree's change leaves the key, and each of the four moves it
        expect(keys[1]).toBe(keys[0]);
        expect(new Set(keys.slice(1)).size).toBe(5);
    });
});
