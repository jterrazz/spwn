package domain

import "spwn.sh/core/machine/hypervisor/contract"

// value: the proof that a guest was locked down: its lockdown's marker read back on the run behind the Mac that just
// ended, by the key of this Mac. It names the guest and that run, and nothing else.
//
// invariant: a proof has no field anything outside this layer can set and no description, so no book, no record and no message
// can hold one: it lives in the memory of the engine that read the marker, and dies with it.
type Proof struct {
	guest string
	run   uint64
}

// value: the proof a marker gives, on the run it was read on; a marker that was not read gives none.
func Proved(guest string, run uint64, marker contract.Marker) (Proof, bool) {
	if !marker.Read || guest == "" || run == 0 {
		return Proof{}, false
	}
	return Proof{guest: guest, run: run}, true
}

// value: whether the proof is the one of this guest, on this run.
func (p Proof) Of(guest string, run uint64) bool {
	return p.guest != "" && p.guest == guest && p.run == run
}

// value: whether the proof is the one of this guest, on any run: what a technology that knows no run can check.
func (p Proof) Names(guest string) bool {
	return p.guest != "" && p.guest == guest
}
