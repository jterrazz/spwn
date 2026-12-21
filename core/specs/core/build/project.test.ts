import { settled } from '@spwn/test/double';
import { join } from 'node:path';

import { background } from '../../../kernel/confirmation/context.ts';
import { lay } from '../__setup__/laid.ts';
import { otherBase } from '../__setup__/library.ts';
import { released } from '../__setup__/machines.ts';
import { building } from './__setup__/building.ts';

const base =
    'ghcr.io/cirruslabs/ubuntu@sha256:2222222222222222222222222222222222222222222222222222222222222222';

afterEach(settled);

describe('project', () => {
    afterEach(released);

    test('a placed build cannot escape machines or fall back to the engine project', async () => {
        // Given - a missing local file, paths outside machines and two escaping parents
        const { on } = await building();
        const caller = join(on.home, 'caller');
        const prefix = `project:${encodeURIComponent(caller)}/`;
        const recipe = `vm:\n    image:\n        from: ${base}\n`;
        lay(join(on.project, 'machines/dev.yaml'), recipe);
        lay(join(caller, 'other.yaml'), recipe);
        lay(join(caller, 'machines/escape.yaml'), 'extends: machines/../other.yaml\n');
        lay(
            join(caller, 'machines/switch.yaml'),
            `extends: project:${encodeURIComponent(on.project)}/machines/dev.yaml\n`,
        );
        const refused = [];
        for (const file of [
            'machines/dev.yaml',
            'machines/../other.yaml',
            '/machines/dev.yaml',
            'machines/escape.yaml',
            'machines/switch.yaml',
        ]) {
            const [exit, , reason] = await on.run('images', 'build', prefix + file);
            refused.push([exit, reason.split(':')[0]]);
        }
        // Then - no recipe may use the engine project or leave the caller project
        expect(refused).toStrictEqual(Array.from({ length: 5 }, () => [2, 'image.no-recipe']));
    });

    test('a placed recipe and its bake stay in the caller project, even on a later read', async () => {
        // Given - two different recipes under the same name, only the caller bakes tool
        const { on, rooted } = await building();
        const caller = join(on.home, 'caller space');
        const prefix = `project:${encodeURIComponent(caller)}/`;
        const file = 'machines/dev.yaml';
        lay(join(on.project, file), `vm:\n    image:\n        from: ${otherBase}\n`);
        lay(join(caller, file), 'extends: machines/base.yaml\n');
        lay(
            join(caller, 'machines/base.yaml'),
            `vm:\n    image:\n        from: ${base}\n        bake: [tool]\n`,
        );

        const built = await on.run('images', 'build', prefix + file);
        const bare = on.calls.find((handler) => handler.meta().name === 'images.build');
        const read = await bare?.invoke(background(), '{}');

        // Then - both the build and its later lookup use the caller project
        expect(built[0]).toBe(0);
        expect(rooted.some((line) => line.includes('apt-get'))).toBe(true);
        expect(read).toStrictEqual({ built: [], current: ['dev'] });
    });
});
