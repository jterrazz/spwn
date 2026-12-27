import { settled } from '@spwn/test/double';
import { chmodSync, mkdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { background } from '../../../packages/core/kernel/confirmation/context.ts';
import type { Shell } from '../../../packages/core/machine/machine/internal/application/gateway/guest.ts';
import {
    bytesOf,
    cleaned,
    copying,
} from '../../../packages/core/machine/machine/specs/machine/__setup__/copying.ts';
import { arranged } from './__setup__/arranged.ts';
import { check, messageOf } from './__setup__/checks.ts';
import type { Check } from './__setup__/checks.ts';
import { deviceKey } from './__setup__/enclave.ts';
import { guest } from './__setup__/guest.ts';
import type { World } from './__setup__/world.ts';

const mebi = 2 ** 20;

// value: the most bytes one command of a machine answers, as the engine's own dial is composed with.
const most = 64 * mebi;

// value: a file many times what a copy may hold at once, and the most this program may grow while it crosses twice, in
// mebibytes: under one time its size.
const large = 200;
const growth = 190;

// value: bytes that no pattern of a part repeats, the same ones on every run.
const spread = (size: number): Uint8Array => {
    const bytes = new Uint8Array(size);
    let state = 7;
    for (let at = 0; at < size; at += 1) {
        state = (state * 48_271) % 2_147_483_647;
        bytes[at] = state % 256;
    }
    return bytes;
};

// value: files no reading as text keeps, under names of a person: every value of a byte, words that are not UTF-8,
// nothing at all, one that ends on a part's end and one a byte past two parts.
const kinds: Readonly<Record<string, Uint8Array>> = {
    'a film of the \u00E9t\u00E9.mp4': spread(mebi + 1),
    'every value.bin': Uint8Array.from({ length: 256 }, (_, at) => at),
    'not UTF-8.jpg': new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0xc3, 0x28, 0xed, 0xa0, 0x80]),
    'nothing at all': new Uint8Array(),
    'part.bin': spread(mebi / 2),
};

// value: the most memory this program was seen to hold.
let peak = 0;

const seen = (): void => {
    peak = Math.max(peak, process.memoryUsage().rss);
};

// value: an input as it is, the memory looked at as each part of it is asked for.
async function* watched(input: AsyncIterable<Uint8Array>): AsyncGenerator<Uint8Array> {
    for await (const part of input) {
        seen();
        yield part;
    }
}

// value: a machine reached by the link's own guest dial, dialed at its first command.
const dialed = (world: World): Shell & { readonly asked: (readonly string[])[] } => {
    const { host, key, pin, port, user } = world.sshd;
    let reached: ReturnType<typeof guest> | undefined;
    const asked: (readonly string[])[] = [];
    const pem = Bun.file(key);
    const open = async () => await guest({ host, port }, deviceKey(await pem.text()), user, pin);
    return {
        asked,
        close: async () => {
            const shell = await reached;
            shell?.close();
        },
        run: async (_context, words, input = new Uint8Array()) => {
            asked.push([...words]);
            reached ??= open();
            const shell = await reached;
            const handed = input instanceof Uint8Array ? input : watched(input);
            const said = await shell.run({ input: handed, most, words });
            seen();
            return said;
        },
    };
};

const same = (at: string, bytes: Uint8Array): boolean => Buffer.from(bytesOf(at)).equals(bytes);

const bitsOf = (at: string): string => (statSync(at).mode % 0o1000).toString(8);

// value: the most this program grew while an act ran, in mebibytes, as each part and each command found it.
const grown = async (act: () => Promise<unknown>): Promise<number> => {
    Bun.gc(true);
    const before = process.memoryUsage().rss;
    peak = before;
    await act();
    return Math.round((peak - before) / mebi);
};

const copyNames: readonly string[] = [
    'each kind of file comes back from the machine byte for byte',
    'a folder of them crosses to another machine and comes back byte for byte',
    'a file keeps its bits of permission there and back',
    'a file is not copied over one there unless it is asked to be, and the one there is whole',
    'a large file crosses both ways byte for byte while this program holds a part of it alone',
];

// value: where the copies cross: a copy by its two ends, answering `copied` or why not, a folder of the machine, a folder
// of this computer's files and the one they come back to.
type Ground = {
    readonly back: string;
    readonly box: string;
    readonly cp: (source: string, destination: string, overwrite?: string) => Promise<string>;
    readonly there: string;
};

type Told = readonly [ok: boolean, detail: string];

const names = Object.keys(kinds);
const film = names[0] ?? '';

function altered(folder: string): Told {
    const others = names.filter(
        (name) => !same(join(folder, name), kinds[name] ?? new Uint8Array()),
    );
    return [others.length === 0, others.join(', ')];
}

async function eachKind({ back, box, cp, there }: Ground): Promise<Told> {
    mkdirSync(box);
    for (const [name, bytes] of Object.entries(kinds)) {
        writeFileSync(join(box, name), bytes);
        await cp(join(box, name), `build:${there}/`);
        await cp(`build:${there}/${name}`, back);
    }
    return altered(back);
}

async function tree({ back, box, cp, there }: Ground): Promise<Told> {
    await cp(box, `build:${there}/one`);
    await cp(`build:${there}/one`, `lab:${there}/two`);
    await cp(`lab:${there}/two`, join(back, 'three'));
    return altered(join(back, 'three'));
}

async function bits({ back, box, cp, there }: Ground): Promise<Told> {
    writeFileSync(join(box, 'run'), 'run');
    chmodSync(join(box, 'run'), 0o755);
    chmodSync(join(box, film), 0o600);
    const kept: string[] = [];
    for (const [name, as] of [
        ['run', 'program'],
        [film, 'private'],
    ] as const) {
        await cp(join(box, name), `build:${there}/${as}`);
        await cp(`build:${there}/${as}`, back);
        kept.push(bitsOf(join(back, as)));
    }
    const said = kept.join(' ');
    return [said === '755 600', said];
}

async function taken({ back, box, cp, there }: Ground): Promise<Told> {
    const program = join(back, 'program');
    const refused = await cp(join(box, film), `build:${there}/program`);
    await cp(`build:${there}/program`, back, 'true');
    const whole = same(program, new TextEncoder().encode('run'));
    await cp(join(box, film), `build:${there}/program`, 'true');
    await cp(`build:${there}/program`, back, 'true');
    const replaced = same(program, kinds[film] ?? new Uint8Array());
    return [refused !== 'copied' && whole && replaced, refused];
}

async function big({ back, box, cp, there }: Ground): Promise<Told> {
    const part = spread(mebi);
    const file = Bun.file(join(box, 'large')).writer();
    for (let at = 0; at < large; at += 1) {
        part[0] = at;
        void file.write(part.slice());
        await file.flush();
    }
    await file.end();
    const held = await grown(async () => {
        await cp(join(box, 'large'), `build:${there}/`);
        await cp(`build:${there}/large`, back);
    });
    const { exitCode } = Bun.spawnSync(['cmp', join(box, 'large'), join(back, 'large')]);
    return [exitCode === 0 && held < growth, `cmp ${exitCode}, grew ${held} MiB`];
}

// invariant: the program's own copy, its scripts and its dial against a real sshd: what `machines cp` carries to a
// machine and back is the same bytes, whatever they are, in a folder of the machine that is taken away at the end.
const copied = async (world: World): Promise<readonly Check[]> => {
    const c = await copying(() => dialed(world));
    const cp: Ground['cp'] = async (source, destination, overwrite = '') => {
        try {
            await c.copier.copy(background(), { destination, overwrite, source });
            return 'copied';
        } catch (error) {
            return messageOf(error);
        }
    };
    const bench = dialed(world);
    const made = await bench.run(background(), ['mktemp', '-d']);
    const there = new TextDecoder().decode(made.output).trim();
    const ground = {
        back: join(c.mac, 'Downloads'),
        box: join(c.mac, 'Projects/a box'),
        cp,
        there,
    };
    const checks: Check[] = [];
    try {
        for (const [at, crossed] of [eachKind, tree, bits, taken, big].entries()) {
            const [ok, detail] = await crossed(ground);
            checks.push(check(copyNames[at] ?? '', ok, detail));
        }
    } finally {
        await bench.run(background(), ['rm', '-rf', '--', there]);
        await bench.close();
        await cleaned();
    }
    return checks;
};

const checks = await copied(arranged());

// invariant: the program's own copy to a real sshd of the guest and back: the same bytes, the same bits of permission,
// nothing replaced unasked, and a large file crosses without being held.
describe('copy.guest', () => {
    afterEach(settled);

    test.each(copyNames.map((name) => [name] as const))('%s', (name) => {
        // Given - files copied to the guest's real sshd and back

        // Then - this holds
        expect(checks.find((each) => each.name === name)).toMatchObject({ ok: true });
    });
});
