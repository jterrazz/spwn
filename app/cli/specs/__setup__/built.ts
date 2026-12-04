import { resolve } from 'node:path';

// value: the member the stories run in, and what the global setup builds and places there once a run: the program,
// the stand-in of Spwn Next every story runs through, and the engine that stops answering.
export const MEMBER = resolve(import.meta.dirname, '../..');
export const ROOT = resolve(MEMBER, '../..');

// value: the folder of the Go program the stories run on, the oracle's `app/cli` under `__legacy__/go`.
export const ORACLE = resolve(ROOT, '__legacy__/go/app/cli');

// value: the file `make port-stories` lays for the length of its run: where it stands, the stories run on the program
// built from `app/cli/spwn.bin.ts` and no longer on the Go one.
export const TYPESCRIPT = resolve(ROOT, '.artifacts/port/stories-build');
export const BINARY = resolve(MEMBER, '.artifacts/go/spwn');
export const OPENED = resolve(MEMBER, '.artifacts/go/spwn-opened');
export const ENGINE = resolve(MEMBER, '.artifacts/go/spwn-engine');
export const LOST = resolve(MEMBER, '.artifacts/go/spwn-lost.mjs');

// value: the engine's own `tart` a ground of machines lays at its place, built once a run, and the file of its sum.
export const TART = resolve(MEMBER, '.artifacts/go/spwn-tart');
export const TART_SUM = `${TART}.sum`;
