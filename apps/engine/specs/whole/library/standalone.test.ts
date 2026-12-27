import { Program } from '@spwn/core/kernel/command/command';
import { background } from '@spwn/core/kernel/confirmation/context';
import { inProcess } from '@spwn/core/kernel/record/process';
import { readdirSync } from 'node:fs';
import { join } from 'node:path';

import { cleared } from '../../../__tests__/__setup__/ground.ts';
import { laidOut, lay } from '../../../__tests__/__setup__/laid.ts';
import { program } from '../../../program.ts';
import { inTree } from '../__setup__/homes.ts';

const alone = Bun.fileURLToPath(import.meta.resolve('./__setup__/alone.ts'));

afterEach(cleared);

describe('standalone', () => {
    // invariant: the Library needs the kernel alone: a program that holds nothing else of Spwn reads a clean folder, ends
    // by itself, so nothing of it watches, and says what the same Library says inside the engine.
    test('the Library alone answers of a clean project what it answers embedded in the engine', async () => {
        // Given - a project with two entries, and nothing else of Spwn
        const { grounds } = await laidOut();
        const { project } = grounds;
        lay(join(project, 'plugins/lint.yaml'), "kind: plugin\nsummary: 'Lint.'\n");
        lay(join(project, 'plugins/shell/plugin.yaml'), "kind: plugin\nsummary: 'Shell.'\n");
        const before = readdirSync(project, { recursive: true });

        // When - it is listed by a program of its own, then by the engine's
        const ran = inTree([process.execPath, alone, project], { PATH: '/usr/bin:/bin' });
        const { calls } = program(grounds).beside({ shelf: inProcess() });
        const embedded = await new Program({
            calls: calls.filter((one) => one.meta().name.startsWith('library.')),
            name: 'shelf',
        }).told(background(), ['library', 'list', '--source', 'yours']);

        // Then - the same words, both entries in them, and the project as it was
        expect(ran).toStrictEqual({ exit: 0, stderr: '', stdout: embedded[1] });
        expect(embedded[1]).toContain('"name":"lint"');
        expect(embedded[1]).toContain('"name":"shell"');
        expect(readdirSync(project, { recursive: true })).toStrictEqual(before);
    });
});
