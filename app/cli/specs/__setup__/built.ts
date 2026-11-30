import { resolve } from 'node:path';

// value: the member the stories run in, and what the global setup builds and places there once a run: the program,
// the stand-in of Spwn Next every story runs through, and the engine that stops answering.
export const MEMBER = resolve(import.meta.dirname, '../..');
export const BINARY = resolve(MEMBER, '.artifacts/go/spwn');
export const OPENED = resolve(MEMBER, '.artifacts/go/spwn-opened');
export const LOST = resolve(MEMBER, '.artifacts/go/spwn-lost.mjs');
export const NO_TART = resolve(MEMBER, '.artifacts/go/no-homebrew/bin/tart');
