import { background, withCancel } from '../../../../../kernel/confirmation/context.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { code } from '../../../__tests__/environment/contract.ts';
import { Runner } from '../../../__tests__/environment/runner.adapter.ts';
import { disk } from '../../../__tests__/hypervisor/disk.adapter.ts';
import { HeldInstalls } from '../../../__tests__/hypervisor/installs.adapter.ts';
import { binary, data } from '../../../__tests__/hypervisor/places.ts';
import {
    hex,
    hosting,
    macho,
    ownTart,
    program,
    sealed,
    sumName,
} from '../../../__tests__/hypervisor/told.ts';
import { tartUntrusted } from '../../../contract/modes.ts';
import { own } from '../../../internal/infrastructure/tart/own.ts';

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

    // invariant: a window opens on every machine at once. Each run summed the 73 MB program for itself, all at the same
    // time, which held 50 MB at the opening of an app with eight machines.
    test('runs asked together never sum the program twice at once, and none is held to bytes read before it asked', async () => {
        // Given - the engine's own `tart`, its sums counted as they are taken, the first of them held open
        const folder = sealed(await disk());
        const held = Promise.withResolvers<undefined>();
        const summed = Promise.withResolvers<undefined>();
        const counted = { most: 0, now: 0, taken: 0 };
        const read = folder.files.read.bind(folder.files);
        const files = new Proxy(folder.files, {
            get: (target, key): unknown =>
                key === 'digest'
                    ? async (asked: Context, name: string, most: number) => {
                          counted.taken += 1;
                          counted.now += 1;
                          counted.most = Math.max(counted.most, counted.now);
                          const sum = await target.digest(asked, name, most);
                          if (counted.taken === 2) {
                              summed.resolve(undefined);
                              await held.promise;
                          }
                          counted.now -= 1;
                          return sum;
                      }
                    : key === 'read'
                      ? read
                      : Reflect.get(target, key, target),
        });
        const runner = new Runner({ [binary]: { says: '[]' } });
        const installs = new HeldInstalls({ [binary]: ownTart() });
        const technology = await own(context, { data, files, hosting, installs, runner });

        // When - eight runs are asked, and the program changes once the first sum has read it
        const first = code(technology.guests(context));
        await summed.promise;
        const others = Array.from(
            { length: 7 },
            async () => await code(technology.guests(context)),
        );
        folder.lay(program, new Uint8Array([...macho, 1]), 0o755);
        await Bun.sleep(5);
        held.resolve(undefined);
        const answers = [await first, ...(await Promise.all(others))];

        // Then - one more sum answers the seven, which are all refused, and no two were taken at once
        expect({ answers, most: counted.most, taken: counted.taken }).toStrictEqual({
            answers: ['', ...Array.from({ length: 7 }, () => tartUntrusted.code)],
            most: 1,
            taken: 3,
        });
    });

    test('a run that leaves never ends the sum the other runs wait for', async () => {
        // Given - the engine's own `tart`, its sums ended by the context they are asked with, one of them held open
        const folder = sealed(await disk());
        const held = Promise.withResolvers<undefined>();
        const summed = Promise.withResolvers<undefined>();
        let taken = 0;
        const read = folder.files.read.bind(folder.files);
        const files = new Proxy(folder.files, {
            get: (target, key): unknown =>
                key === 'digest'
                    ? async (asked: Context, name: string, most: number) => {
                          taken += 1;
                          if (taken === 2) {
                              summed.resolve(undefined);
                              await held.promise;
                          }
                          asked.signal.throwIfAborted();
                          return await target.digest(asked, name, most);
                      }
                    : key === 'read'
                      ? read
                      : Reflect.get(target, key, target),
        });
        const runner = new Runner({ [binary]: { says: '[]' } });
        const installs = new HeldInstalls({ [binary]: ownTart() });
        const technology = await own(context, { data, files, hosting, installs, runner });

        // When - two runs wait for the next sum, and the one that asked for it first leaves
        const first = code(technology.guests(context));
        await summed.promise;
        const [leaving, leave] = withCancel(context);
        const left = code(technology.guests(leaving));
        const stays = code(technology.guests(context));
        await Bun.sleep(5);
        leave();
        held.resolve(undefined);
        await left;

        // Then - the one that stays is answered, by the same sum
        expect({ first: await first, stays: await stays, taken }).toStrictEqual({
            first: '',
            stays: '',
            taken: 3,
        });
    });
});
