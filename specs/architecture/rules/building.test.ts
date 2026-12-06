import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const core = fileURLToPath(new URL('../../../core/', import.meta.url));

// value: the one handle that reaches a build guest by name: defined where the fleet is composed, declared in the
// engine's fleet type, and opened from only by the engine's own opener, the one the bake and the parts' jobs go through.
const internal = 'locateBuilding';
const holders = [
    'core.ts',
    'engine/engine/internal/application/opened.ts',
    'engine/engine/internal/application/spaces.ts',
];

function sources(folder: string): readonly string[] {
    return readdirSync(folder, { withFileTypes: true }).flatMap((entry) => {
        const path = join(folder, entry.name);
        if (entry.isDirectory()) {
            return entry.name === 'node_modules' ? [] : sources(path);
        }
        return path.endsWith('.ts') && !path.endsWith('.test.ts') ? [path] : [];
    });
}

describe('building', () => {
    test('no module but the composition and the engine opener names the handle that reaches a build guest by name, so no owner-facing lookup can', () => {
        // Given - every source of the core that is not a test, and the ones that name the handle
        const naming = sources(core)
            .filter((file) => readFileSync(file, 'utf8').includes(internal))
            .map((file) => relative(core, file))
            .toSorted();

        // Then - they are the three that define, declare and open it, never life, switches or any other caller
        expect(naming).toStrictEqual(holders);
    });
});
