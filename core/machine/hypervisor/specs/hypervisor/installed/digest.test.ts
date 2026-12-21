import { background } from '../../../../../kernel/confirmation/context.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { tartUntrusted } from '../../../contract/modes.ts';
import { own } from '../../../internal/infrastructure/tart/own.ts';
import { code } from '../../__setup__/contract.ts';
import { Runner } from '../../__setup__/runner.adapter.ts';
import { disk } from '../__setup__/disk.adapter.ts';
import { HeldInstalls } from '../__setup__/installs.adapter.ts';
import { binary, data } from '../__setup__/places.ts';
import { hex, hosting, macho, ownTart, program, sumName } from '../__setup__/told.ts';

const context = background();

describe('digest', () => {
    test('each run verifies a large program without requesting its contents', async () => {
        // Given - a program spanning three chunks, with its installed sum
        const folder = await disk();
        const bytes = new Uint8Array(2_097_153);
        bytes.set(macho);
        bytes[2_097_152] = 9;
        folder.lay(program, bytes, 0o755);
        folder.lay(sumName, hex(bytes), 0o600);
        const { files } = folder;
        const read = files.read.bind(files);
        const reads: string[] = [];
        const observed = new Proxy(files, {
            get: (target, key): unknown =>
                key === 'read'
                    ? async (asked: Context, name: string, most: number) => {
                          reads.push(name);
                          return await read(asked, name, most);
                      }
                    : Reflect.get(target, key, target),
        });
        const runner = new Runner({ [binary]: { says: '[]' } });
        const technology = await own(context, {
            data,
            files: observed,
            hosting,
            installs: new HeldInstalls({ [binary]: ownTart() }),
            runner,
        });
        await technology.guests(context);
        bytes[2_097_152] = 8;
        folder.lay(program, bytes, 0o755);

        // Then - a same-size edit at the tail blocks the next launch
        const refused = await code(technology.guests(context));
        expect(refused).toBe(tartUntrusted.code);
        expect(runner.asked()).toHaveLength(1);
        expect(reads).toStrictEqual([sumName, sumName, sumName]);
    });
});
