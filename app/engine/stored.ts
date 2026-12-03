import type { Carried } from './shelved.ts';
import { embedded } from './stored.generated.ts';

// invariant: the store the shipped engine carries is embedded when the engine is built, as the oracle's `go:embed`
// (`store/store.go:24`, PLAN-TS amendment 103 (b)): `make generate` writes its files into `stored.generated.ts`, held
// to the store's folder byte for byte by a test. It is handed to the program from inside the program, never read from
// a folder of the environment.
export function store(): Carried {
    return new Map(
        Object.entries(embedded).map(([path, text]) => [
            path,
            new Uint8Array(Buffer.from(text, 'base64')),
        ]),
    );
}
