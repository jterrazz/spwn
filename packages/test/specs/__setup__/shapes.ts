// value: the shape of one answer whose values are the machine's own: the marks it is told by. A model agrees with the
// real program when each of its marks is one of the real answer's, which may hold more: a disk, an interface, a line.

export type Marks = (stdout: string) => readonly string[];

function lines(stdout: string): readonly string[] {
    return stdout.split('\n').filter((line) => line !== '');
}

// value: a line with each number in it replaced by a mark as wide as the number and the blanks before it.
function widths(line: string): string {
    return line.replaceAll(/ *\d+(?:\.\d+)?/gu, (found) => '#'.repeat(found.length));
}

// value: how many words each line of a table holds, each count once.
function columns(stdout: string): readonly string[] {
    return [
        ...new Set(
            lines(stdout).map(
                (line) => `${line.replace(':', ': ').trim().split(/\s+/u).length} words`,
            ),
        ),
    ];
}

// value: three averages, the tasks that run among all, and the last process.
const loads = /^(?:\d+\.\d\d ){3}\d+\/\d+ \d+\n$/u;

// value: the counts of `netstat`, by the column each ends at: a row says a number or a dash there.
const counted = ['Ipkts', 'Ierrs', 'Ibytes', 'Opkts', 'Oerrs', 'Obytes', 'Coll'];

function interfaceRows(stdout: string): readonly string[] {
    const [head = '', ...rows] = lines(stdout);
    const ends = counted.map((name) => head.indexOf(name) + name.length);
    return [
        head,
        ...rows.map((row) => {
            const kind = row.includes('<Link#') ? 'link' : 'address';
            const named = row.slice(0, 11).trim() === '' ? 'unnamed' : 'named';
            const cells = ends.map((end) => {
                const cell = /\S+$/u.exec(row.slice(0, end))?.[0] ?? '';
                const closed = /^(?:\s|$)/u.test(row.slice(end));
                return closed && /^\d+$/u.test(cell) ? 'number' : cell;
            });
            const hardware = /<Link#\d+> +(?:[\da-f]{2}:){5}/u.test(row) ? ' with an address' : '';
            return `${named} ${kind}${hardware}: ${cells.join(' ')}`;
        }),
    ];
}

// value: a driver as `ioreg` writes it: its first line, its properties by their names in their order, the counts its
// statistics hold in any order, and the lines a disk under it opens with.
function driver(stdout: string): readonly string[] {
    const said = lines(stdout);
    const open = said.indexOf('  | {');
    const close = said.indexOf('  | }');
    const rows = said.slice(open + 1, close);
    const names = rows.map((row) => /^ {2}\| {3}"(?<name>[^"]+)" = /u.exec(row)?.groups?.name);
    const statistics = rows.find((row) => row.includes('"Statistics" = {')) ?? '';
    const counts = Array.from(
        statistics.matchAll(/"(?<name>[^"]+)"=\d+/gu),
        (found) => found.groups?.name ?? '',
    );
    return [
        (said[0] ?? '').replaceAll(/0x[\da-f]+|\d+/gu, '#'),
        `${open} ${names.join(', ')}`,
        counts.toSorted().join(', '),
        (said[close + 1] ?? '').trimEnd(),
        (said[close + 2] ?? '').replaceAll(
            /(?<=^ {2}\+-o ).*(?= {2}<class )|(?<=<class IOMedia, id 0x).*$/gu,
            '',
        ),
    ];
}

// value: the shape of each answer of `shaped.txt`, by its line.
export const shapes: Readonly<Record<string, Marks>> = {
    'macos: ioreg -r -c IOBlockStorageDriver -k Statistics': driver,
    'macos: netstat -ib': interfaceRows,
    'ubuntu-24.04: cat /proc/diskstats': columns,
    'ubuntu-24.04: cat /proc/loadavg': (stdout) => [loads.test(stdout) ? 'a load' : stdout],
    'ubuntu-24.04: cat /proc/meminfo': (stdout) => lines(stdout).map(widths),
    'ubuntu-24.04: cat /proc/net/dev': (stdout) => [
        ...lines(stdout).slice(0, 2),
        ...columns(stdout),
    ],
    'ubuntu-24.04: df -Pk /': (stdout) => [
        (lines(stdout)[0] ?? '').replaceAll(/ +/gu, ' '),
        ...columns(stdout),
    ],
};

// value: the answers a real run compares on one system, each with the command that asks for it and its shape.
export function shapesOn(system: string): readonly (readonly [readonly string[], Marks])[] {
    return Object.entries(shapes)
        .filter(([line]) => line.startsWith(`${system}: `))
        .map(([line, marks]) => [line.slice(system.length + 2).split(' '), marks]);
}

// value: what a model says that the real program does not, by their marks; an answer with no mark is one itself.
export function strange(marks: Marks, model: string, real: string): readonly string[] {
    const known = marks(real);
    const said = marks(model);
    return model === '' || said.length === 0
        ? ['the model says nothing']
        : said.filter((mark) => !known.includes(mark));
}
