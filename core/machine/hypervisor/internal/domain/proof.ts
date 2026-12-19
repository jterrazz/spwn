import type { Marker } from '../../contract/hypervisor.ts';

// value: the proof that a guest was locked down: its lockdown's marker read back on the run behind the Mac that just
// ended, by the key of this Mac. It names the guest and that run, including the disk when required.
//
// invariant: a proof has no field anything outside this class can read or set and no description, so no book, no
// record and no message can hold one, and nothing read back from one is a proof: it lives in the memory of the engine
// that read the marker, and dies with it.
export class Proof {
    readonly #guest: string;
    readonly #run: number;
    readonly #expected: string | undefined;

    private constructor(guest: string, run: number, expected?: string) {
        this.#guest = guest;
        this.#run = run;
        this.#expected = expected;
    }

    // value: the proof a marker gives, on the run it was read on; a marker that was not read gives none.
    static proved(
        guest: string,
        run: number,
        marker: Marker,
        expected?: string,
    ): Proof | undefined {
        if (!marker.read || guest === '' || run === 0 || expected === '') {
            return undefined;
        }
        return new Proof(guest, run, expected);
    }

    // value: whether the proof is the one of this guest, on this run.
    of(guest: string, run: number, expected?: string): boolean {
        return this.names(guest, expected) && this.#run === run;
    }

    // value: whether the proof is the one of this guest, on any run: what a technology that knows no run can check.
    names(guest: string, expected?: string): boolean {
        return this.#guest !== '' && this.#guest === guest && this.#expected === expected;
    }
}

// value: the proof a marker gives, on the run it was read on; a marker that was not read gives none.
export function proved(
    guest: string,
    run: number,
    marker: Marker,
    expected?: string,
): Proof | undefined {
    return Proof.proved(guest, run, marker, expected);
}
