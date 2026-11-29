export const KINDS = ['css', 'fonts', 'js'] as const;

export const MEASURES = ['brotli', 'files', 'raw'] as const;

export type Kind = (typeof KINDS)[number];

export type Measure = (typeof MEASURES)[number];

// value: the most the production build may weigh, in bytes (and font files), the next 500 B above what it weighs: js
// value: 657,057 raw and 173,819 brotli (the shared source's refusal codes, machinefile.another-kind and remote.not-a-vm among its words, the five of its add and forget with their confirmation, a machine's key as a type every route is built from, and a need another Mac reported, drawn as said with no gesture, and machines.too-little-disk among its words), css 93,314 raw and 17,820 brotli (Geist Mono's symbols face inlined in it),
// value: fonts 62,784 raw and 62,798 brotli in 4 files (variable Geist and Geist Mono 400, each Latin and
// value: Latin-extended).
// value: A change that grows one past its line raises the line here, in its own diff, where a reviewer reads it.
export const BUDGET: Record<Kind, Partial<Record<Measure, number>>> = {
    css: { brotli: 18_000, raw: 93_500 },
    fonts: { brotli: 63_000, files: 4, raw: 63_000 },
    js: { brotli: 174_000, raw: 657_500 },
};
