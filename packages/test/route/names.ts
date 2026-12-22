const special = /[$()*+.?[\\\]^{|}]/gu;

// value: the whole name of one test, every sign escaped, which a cell hands bun test.
export function pattern(name: string): string {
    return `^${name.replaceAll(special, String.raw`\$&`)}$`;
}

const entities: Readonly<Record<string, string>> = {
    amp: '&',
    apos: "'",
    gt: '>',
    lt: '<',
    quot: '"',
};
const unescaped = (text: string): string =>
    text.replaceAll(
        /&(?:(?<entity>amp|apos|gt|lt|quot)|#(?<code>\d+));/gu,
        (_all: string, entity: string | undefined, code: string | undefined) =>
            entity === undefined ? String.fromCodePoint(Number(code)) : (entities[entity] ?? ''),
    );

// value: a sign a name may not hold: a tab or a line ends the lines the router counts names and cells by, and no
// other control sign reads in a report.
const control = /\p{Cc}/u;

// invariant: the names a suite declares, read from the JUnit report of a listing run: each test's name with the
// describes it stands in, as bun test joins them; a name that holds a control sign, and two names alike, are refused,
// since a cell asked for one name could not tell which it ran.
export function collected(file: string, report: string): readonly string[] {
    const names: string[] = [];
    const suites: string[] = [];
    for (const tag of report.matchAll(
        /<(?<close>\/?)(?<kind>testsuite|testcase) name="(?<name>[^"]*)"|<\/testsuite>/gu,
    )) {
        const { close, kind, name } = tag.groups ?? {};
        if (kind === undefined) {
            suites.pop();
        } else if (kind === 'testsuite' && close === '') {
            suites.push(unescaped(name ?? ''));
        } else if (kind === 'testcase') {
            const title = [...suites.slice(1), unescaped(name ?? '')].join(' ');
            if (control.test(title)) {
                throw new Error(
                    `refused: ${file} names ${JSON.stringify(title)}, which holds a tab, a line break or another control sign: a name a cell runs is one line`,
                );
            }
            if (names.includes(title)) {
                throw new Error(`refused: ${file} declares "${title}" twice`);
            }
            names.push(title);
        }
    }
    return names;
}

// invariant: a cell suite whose listing run named no test is refused, since it would pass having run nothing: its body
// threw before it declared one, or it declares none.
export function listedNames(
    file: string,
    names: readonly string[],
    said: string,
): readonly string[] {
    if (names.length === 0) {
        throw new Error(
            `refused: ${file} declares no test: its body threw or declared none, and a cell suite that lists no name would pass having run nothing\n${said}`,
        );
    }
    return names;
}

// value: how many tests a cell's JUnit report says ran, those it skipped aside.
export function ranIn(junit: string): number {
    return (junit.match(/<testcase /gu)?.length ?? 0) - (junit.match(/<skipped/gu)?.length ?? 0);
}

const escapes: Readonly<Record<string, string>> = {
    '"': '&quot;',
    '&': '&amp;',
    "'": '&apos;',
    '<': '&lt;',
    '>': '&gt;',
};

const escaped = (text: string): string =>
    text.replaceAll(/["&'<>]/gu, (one) => escapes[one] ?? one);

// value: the JUnit line of the one test a cell ran and passed: the suite's path from the root of the repository, and the
// name and the assertions as the cell's own report wrote them, the name being the test's alone, with no describe before
// it, as every report of `bun test` writes it.
export function reported(file: string, junit: string): string {
    const ran =
        junit.split('<testcase ').find((part, at) => at > 0 && !part.includes('<skipped')) ?? '';
    const name = /^name="(?<name>[^"]*)"/u.exec(ran)?.groups?.name ?? '';
    const assertions = /assertions="(?<count>\d+)"/u.exec(ran)?.groups?.count ?? '0';
    return `<testcase name="${name}" classname="" time="0" file="${escaped(file)}" line="1" assertions="${assertions}" />`;
}

// value: the JUnit line of a test whose cell did not pass, so a report never reads as a suite that passed whole.
export function failedLine(file: string, name: string): string {
    return `<testcase name="${escaped(name)}" classname="" time="0" file="${escaped(file)}" line="1" assertions="0"><failure /></testcase>`;
}

// invariant: a cell passed when it ended 0 having run exactly one test, never none nor a neighbour too.
export function ranOnce(code: number, junit: string): boolean {
    return code === 0 && ranIn(junit) === 1;
}

export function passedLine(
    file: string,
    opened: { readonly code: number; readonly junit: string },
): string | undefined {
    return ranOnce(opened.code, opened.junit) ? reported(file, opened.junit) : undefined;
}

// value: what a cell that did not run exactly one test says: its code, its count and its output, and when the output
// says a disk was full, that the run's one image is shared by every cell of the run.
export function failure(
    title: string,
    opened: { readonly code: number; readonly stderr: string; readonly stdout: string },
    ran: number,
): string {
    const full = /ENOSPC|no space left on device/iu.test(`${opened.stdout}${opened.stderr}`)
        ? ": a disk was full, and the cell's /tmp is a folder of the run's one image, shared by every cell of the run, so a neighbour may have filled it"
        : '';
    return `the cell of "${title}" ended ${String(opened.code)} with ${String(ran)} test run, never exactly one${full}:\n${opened.stdout}${opened.stderr}`;
}

// value: the suites the tree holds that a run would leave out, in the tree's order.
export function unrun(held: readonly string[], run: readonly string[]): readonly string[] {
    return held.filter((file) => !run.includes(file));
}
