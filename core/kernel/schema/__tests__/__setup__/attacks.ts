const head = 'kind: recipe\nname: soup\nsteps:\n';
const bom = String.fromCodePoint(0xfe_ff);
const separator = String.fromCodePoint(0x20_28);
const nextLine = String.fromCodePoint(0x85);

// value: the documents a reader that is not go-yaml reads otherwise than go-yaml: each was read wrong, or refused
// where the oracle reads, by the reading this one replaced. The oracle judges every one in the differential.
export const attacks: readonly string[] = [
    `${head}    - boil: !!binary aGk=\n`,
    `${head}    - !!binary boil: x\n`,
    `${head}    - boil: !!timestamp nope\n`,
    `${head}    - boil: !!omap x\n`,
    `${head}    - boil: !!merge x\n`,
    `${head}    - !!merge boil: x\n`,
    `${head}    - boil: !custom x\n`,
    `${head}    - boil: !! x\n`,
    `${head}    - boil: !x,y\n`,
    `${head}    - boil: !!int water\n`,
    `${head}    - boil: !!str 12\n`,
    `${head}    - boil: ! 12\n`,
    `${head}    - boil: |\n      water`,
    `${head}    - boil: >\n      water`,
    `${head}    - boil: |2\n        water`,
    `${head}    - boil: |+\n      water`,
    `${head}    - boil: |-\n      water\n\n`,
    `${head}    - boil: >\n      hot\n      water\n\n      now\n`,
    `${head}    - boil: "abc\\"`,
    `${head}    - boil: "abc\\"\n`,
    `${head}    - boil: "\\'"\n`,
    `${head}    - boil: "\\/"\n`,
    `${head}    - boil: "hot\n      water"\n`,
    `${head}    - boil: "hot\n\n      water"\n`,
    `${head}    - boil: "hot\\\n      water"\n`,
    `${head}    - boil: "hot  \n   water"\n`,
    `${head}    - boil: 'hot\n      water'\n`,
    `${head}    - boil: "hot\nwater"\n`,
    `${head}    - boil: "hot\n---\n      water"\n`,
    `${head}    - boil: hot\n      water\n`,
    `kind: recipe\nname: soup\nsteps: [{boil: !!str}]\n`,
    `{"kind":"recipe","name":"soup","steps":[{"boil":!x}]}`,
    `kind: recipe\nname: soup\nsteps: [{boil: :a}]\n`,
    `kind: recipe\nname: soup\nsteps: [{boil: a?b}]\n`,
    `kind: recipe\nname: soup\nsteps: [{boil: http://a.b/c?d=e#f}]\n`,
    `kind: recipe\nname: soup\nsteps: [{boil: a:}]\n`,
    `kind: recipe\nname: soup\nsteps: [{boil: -}]\n`,
    `kind: recipe\nname: soup\nsteps: [{? boil: x}]\n`,
    `kind: recipe\nname: soup\nsteps: [{boil: x}]\ntags: [a\n  - b]\n`,
    `kind: recipe\nname: soup\n\t\n${head.slice(24)}    - boil: x\n`,
    `kind: recipe\nname: soup\n \t\n${head.slice(24)}    - boil: x\n`,
    `kind: recipe\nname: soup\n\t# hot\n${head.slice(24)}    - boil: x\n`,
    `kind: recipe\n# first\n\t# second\nname: soup\n${head.slice(24)}    - boil: x\n`,
    `kind: recipe\nname: "soup"\n\t\n${head.slice(24)}    - boil: x\n`,
    `kind: recipe\nname: "soup"\n \t\n${head.slice(24)}    - boil: x\n`,
    `kind: recipe\nname: "soup"\n\t# hot\n${head.slice(24)}    - boil: x\n`,
    `${head}    - boil: x\n\t\n    - fry: y\n`,
    `${head}    - boil: x\n \t\n    - fry: y\n`,
    `${head}    - boil: x\n\t# hot\n    - fry: y\n`,
    `${head}    - boil: "x"\n\t\n    - fry: y\n`,
    `${head}    - boil: "x"\n    \t\n    - fry: y\n`,
    `${head}    - boil: "x"\n\t# hot\n    - fry: y\n`,
    `${head}    - boil: x\ntags: [\n  - b]\n`,
    `${head}    - boil: x\ntags: [a,\n  - b]\n`,
    `${head}    - boil: x\ntags: [a: \n  - b]\n`,
    `${head}    - boil: x\nnote: {says:\n  - b}\n`,
    `${head}    - boil: |\n        water`,
    `${head}    - boil: >\n        water`,
    `${head}    - boil: |+\n        water`,
    `${head}    - boil: |+\n      water\n\n\n`,
    `${head}    - boil: |+\n      water\n\n\n    - fry: y\n`,
    `${head}    - boil: |+\n      water\n\n    \n    - fry: y\n`,
    `${head}    - boil: >+\n      hot\n      water\n\n\n    - fry: y\n`,
    `${head}    - boil: |+\n\n\n    - fry: y\n`,
    `${head}    - boil: |+\n\n\n`,
    `${head}    - boil: |2+\n        water\n\n\n    - fry: y\n`,
    `${head}    - boil: "so${separator}up"\n`,
    `${head}    - boil: x\nnote: ${'['.repeat(256)}${']'.repeat(256)}\n`,
    `kind: recipe\nname: soup\t\n${head.slice(24)}    - boil: x\n`,
    `kind: recipe\nname:\tsoup\n${head.slice(24)}    - boil: x\n`,
    `kind: recipe\nname: soup\n${head.slice(24)}    -\tboil: x\n`,
    `${head}    - boil: x\nserves: True\n`,
    `${head}    - boil: x\nserves: FALSE\n`,
    `${head}    - boil: x\nserves: yes\n`,
    `${head}    - boil: x\nserves: !!bool maybe\n`,
    `${head}    - boil: x\nname: "soup"#\n`,
    `${head}    - boil: x\nnote:\n    &a: says: x\n`,
    `${head}    - boil: so${separator}up\n`,
    `${head}    - boil: so${nextLine}up\n`,
    `${head}    - boil: x\r    - fry: y\r`,
    `${bom}${head}    - boil: x\n`,
    `${head}${bom}    - boil: x\n`,
    `${head}    - boil: x\n${bom}tags: [a]\n`,
    `%YAML 1.1\n---\n${head}    - boil: x\n`,
    `%YAML 1.2\n---\n${head}    - boil: x\n`,
    `%TAG !e! tag:yaml.org,2002:\n---\n${head}    - boil: !e!int 1\n`,
    `${head}    - boil: !e!int 1\n`,
    `${head}    - boil: x\n...\n`,
    `${head}    - boil: x\n---\n`,
    `${head}    - boil: x\n--- |\n  second`,
    `${head}    - boil: x\n...\n# only a comment\n`,
    `${head}    - boil: x\n...\n]\n`,
    `${head}    - boil: &a x\n    - boil: *a\n    - boil: *b\n`,
    `${head}    - boil: x\n? [a, b]\n: c\n`,
    `${head}    - boil: x\n? heat\n: low\n`,
    `${head}    - boil: x\n# a head\n- stray\n`,
    `# a head\n\n# another\n${head}    # stem\n    - # line\n      boil: x\n`,
    `${head}    - boil: x # line\n      # foot\n    - fry: y\n# tail\n`,
    `${head}    - boil: x\ntags: [a, # in brackets\n  b] # after\n`,
    `${head}    - boil: x\ntags: [a, b\n`,
    `${head}    - boil: x\ntags: {a\n`,
    `${head}    - boil: x\n  tags: [a]\n`,
    `${head}    - boil: x\n   - fry: y\n`,
    `${head}    - boil: ${'a'.repeat(1030)}: x\n`,
    `${head}    - ${'a'.repeat(1030)}: x\n`,
    `${head}    - boil: x\n${'a'.repeat(1023)}: x\n`,
    `${head}    - boil: x\n${'a'.repeat(1024)}: x\n`,
    `${head}    - boil: x\n${'a'.repeat(1025)}: x\n`,
    `${head}    - boil: x\nnote: [${'a'.repeat(1023)}: x]\n`,
    `${head}    - boil: x\nnote: [${'a'.repeat(1024)}: x]\n`,
    `${head}    - boil: x\nnote: [${'a'.repeat(1025)}: x]\n`,
    `${head}    - boil: x\n"heat": low\n'tags': [hot]\n`,
    `${head}    - boil: x\nheat: low\nheat: high\n`,
    `${head}    - {boil: x, boil: y}\n`,
    `- kind: recipe\n`,
    `recipe\n`,
    `"kind: recipe`,
    `~\n`,
    ``,
    `\n`,
    `# nothing\n`,
    `---\n`,
    `--- # nothing\n...\n`,
    `[`,
    `]`,
    `{`,
    `@\n`,
    `\t`,
    `key: [\tvalue\t]\n`,
];

const encoder = new TextEncoder();
const frame = [`${head}    - boil: `, 'x\n'] as const;

function framed(middle: readonly number[]): Uint8Array {
    const [before, after] = frame;
    return Uint8Array.from([...encoder.encode(before), ...middle, ...encoder.encode(after)]);
}

function units(text: string): number[] {
    return Array.from(text, (one) => one.codePointAt(0) ?? 0);
}

function utf16(codes: readonly number[], little: boolean): Uint8Array {
    const order = little ? ([0xff, 0xfe] as const) : ([0xfe, 0xff] as const);
    const bytes = codes.flatMap((code) => {
        const pair = [Math.floor(code / 256), code % 256];
        return little ? pair.toReversed() : pair;
    });
    return Uint8Array.from([...order, ...bytes]);
}

function utf16Cases(little: boolean): readonly Uint8Array[] {
    const [before, after] = frame;
    const wrap = (middle: readonly number[]): Uint8Array =>
        utf16([...units(before), ...middle, ...units(after)], little);
    return [
        wrap(units('soup')),
        wrap([0xd8_3d, 0xde_00]),
        wrap([0xd8_00]),
        wrap([0xdc_00]),
        wrap([0xdb_ff, 0xdb_ff]),
        wrap([0xd8_00, 0x00_41]),
        wrap([0xdf_ff, 0xd8_00, 0xdc_00]),
        utf16(units(before), little).subarray(0, 2 * units(before).length + 3),
        utf16([...units(before), 0xd8_00], little),
    ];
}

// value: the documents that are bytes no JSON string holds: a UTF-8 text that is no text (a surrogate, a code past the
// last plane, an overlong form, a lead or a trailing octet that is wrong, a sequence cut short) and the same document
// in UTF-16 of either order, with its pairs whole, cut or wrong. The oracle judges every one in the differential.
export const byteAttacks: readonly Uint8Array[] = [
    framed([0xed, 0xa0, 0x80]),
    framed([0xed, 0xaf, 0xbf]),
    framed([0xed, 0xb0, 0x80]),
    framed([0xed, 0xbf, 0xbf]),
    framed([0xed, 0xa0, 0x80, 0xed, 0xb0, 0x80]),
    framed([0xf4, 0x90, 0x80, 0x80]),
    framed([0xf4, 0x8f, 0xbf, 0xbf]),
    framed([0xee, 0x80, 0x80]),
    framed([0xc0, 0x80]),
    framed([0xe0, 0x80, 0x80]),
    framed([0xf0, 0x80, 0x80, 0x80]),
    framed([0x80]),
    framed([0xff]),
    framed([0xf8, 0x88, 0x80, 0x80, 0x80]),
    framed([0xe2, 0x28, 0xa1]),
    framed([0xe2, 0x82]),
    framed([0xc3]),
    Uint8Array.from([...encoder.encode(`${head}    - boil: x\n`), 0xed, 0xa0, 0x80]),
    Uint8Array.from([...encoder.encode(`${head}    - boil: x\n`), 0xe2, 0x82]),
    ...utf16Cases(true),
    ...utf16Cases(false),
];
