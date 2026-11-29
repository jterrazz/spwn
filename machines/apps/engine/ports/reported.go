package ports

import (
	"slices"
	"strings"
	"unicode"

	"github.com/jterrazz/studio-station/apps/engine/catalog"
	"github.com/jterrazz/studio-station/apps/engine/core/machine"
	"github.com/jterrazz/studio-station/apps/engine/core/verdict"
)

const (
	bindLetters    = "0123456789abcdefABCDEF.:*[]%"
	versionLetters = nameLetters + "+_"
	nameMost       = 63
	wordMost       = 64
	portMost       = 65535
)

func Words(s string) string {
	// invariant: the words of a report are drawn in a terminal, a menu and a
	// window, so they hold no character that moves what is drawn around it:
	// every control character, a newline and an escape among them, and
	// every bidi control is taken out where the report comes in.
	return strings.Map(func(r rune) rune {
		if unicode.IsControl(r) || unicode.Is(unicode.Bidi_Control, r) {
			return -1
		}
		return r
	}, s)
}

func (m MacPorts) Reported(reporter string) MacPorts {
	// invariant: the ports another Mac reported are built here, field by
	// field, from what that Mac wrote and never handed on as written: a
	// field this builder does not name is absent. They are the reporter's,
	// under the name this Mac's own records give it, and never This Mac's:
	// a port of them is the reporter's own or one of a VM on the reporter,
	// whatever Mac the report says it is on. A number is held as a number
	// in its range, a state as one of its words, a name in the letters of
	// a name, an address built again from its parts, every other word
	// without its control and bidi characters; a row whose machine or port
	// is none is dropped.
	out := MacPorts{
		Name: reporter, Reachable: m.Reachable,
		Engine:     EngineInfo{Running: m.Engine.Running, Version: made(m.Engine.Version, versionLetters, wordMost)},
		PublicName: named(m.PublicName, 253),
		Serve:      oneOf(m.Serve, ServeOn, ServeOff),
		HTTPS:      oneOf(m.HTTPS, HTTPSPort, HTTPSPath, HTTPSOff),
		MacQuiet:   count(m.MacQuiet),
	}
	if r := m.Range; r != nil {
		out.Range = &Range{Low: port(r.Low), High: port(r.High), Reserved: count(r.Reserved), Free: count(r.Free), MaxPerVM: count(r.MaxPerVM)}
	}
	out.Shared = every(m.Shared, SharedPort.reported)
	out.NotShared = every(m.NotShared, func(n NotShared) (NotShared, bool) {
		vm := named(n.VM, nameMost)
		return NotShared{VM: vm, Count: count(n.Count), Detail: Words(n.Detail)}, vm != ""
	})
	out.Quiet = every(m.Quiet, func(q Quiet) (Quiet, bool) {
		vm := named(q.VM, nameMost)
		return Quiet{VM: vm, Count: count(q.Count)}, vm != ""
	})
	out.Rights = every(m.Rights, func(r VMRights) (VMRights, bool) {
		vm := named(r.VM, nameMost)
		return VMRights{VM: vm, Line: Words(r.Line)}, vm != ""
	})
	out.Listening = every(m.Listening, func(l Machine) (Machine, bool) {
		ref, ok := theirs(l.Ref, reporter)
		return Machine{Ref: ref, At: oneOf(l.At, OnMac, BehindMac, Bridged), Listening: every(l.Listening, Listener.reported), Answer: answer(l.Answer)}, ok
	})
	out.Ports = every(m.Ports, func(p Port) (Port, bool) { return p.reported(reporter) })
	return out
}

func theirs(r machine.Ref, reporter string) (machine.Ref, bool) {
	// invariant: a report speaks of its reporter and of the VMs on it, and
	// of no other machine: the Mac of a reported machine is the reporter,
	// never the Mac the report names, so nothing drawn from it is ever
	// aimed at This Mac.
	if r.On == "" {
		return machine.Ref{Name: reporter}, true
	}
	vm := named(r.Name, nameMost)
	return machine.Ref{Name: vm, On: reporter}, vm != ""
}

func (s SharedPort) reported() (SharedPort, bool) {
	out := SharedPort{
		VM: named(s.VM, nameMost), GuestPort: port(s.GuestPort), Reserved: port(s.Reserved),
		State:   oneOf(s.State, PhaseNone, PhaseShared, PhaseClosing, PhaseWaiting, PhaseRefused, PhaseNotAllowed, PhaseGone, PhaseUnknown),
		Process: Words(s.Process), HTTP: s.HTTP, Pinned: s.Pinned, Profile: named(s.Profile, nameMost), Label: Words(s.Label),
		To:   oneOf(s.To, catalog.AudienceLocal, catalog.AudiencePrivate, catalog.AudiencePublic),
		URLs: URLSet{Local: rebuilt(s.URLs.Local), Public: rebuilt(s.URLs.Public)},
		Bind: made(s.Bind, bindLetters, wordMost), Detail: Words(s.Detail), ReservedAt: s.ReservedAt,
	}
	if s.LastSeenAt != nil {
		seen := *s.LastSeenAt
		out.LastSeenAt = &seen
	}
	return out, out.VM != "" && out.GuestPort != 0
}

func (l Listener) reported() (Listener, bool) {
	out := Listener{Port: port(l.Port), Bind: made(l.Bind, bindLetters, wordMost), Process: Words(l.Process), PID: count(l.PID)}
	return out, out.Port != 0
}

func (p Port) reported(reporter string) (Port, bool) {
	ref, ok := theirs(p.Machine, reporter)
	out := Port{
		Machine: ref, Port: port(p.Port), Process: Words(p.Process), PID: count(p.PID),
		Binds: every(p.Binds, func(b string) (string, bool) {
			bind := made(b, bindLetters, wordMost)
			return bind, bind != ""
		}),
		Reach: Outside, Device: p.Device, Stopped: p.Stopped, Answer: answer(p.Answer),
	}
	if slices.Contains([]Reach{ThisMachine, Tailnet, Outside}, p.Reach) {
		out.Reach = p.Reach
	}
	if d := p.Declared; d != nil {
		out.Declared = &Declaration{Machine: ref.Name, Port: out.Port, Via: named(d.Via, nameMost), URL: rebuilt(d.URL), By: Words(d.By)}
	}
	if v := p.Verified; v != nil {
		out.Verified = &Verified{Seen: v.Seen, Missing: Words(v.Missing)}
	}
	return out, ok && out.Port != 0
}

func (s Status) reported() Status {
	return Status{
		State:     oneOf(s.State, catalog.StateOK, catalog.StateDegraded, catalog.StateAbsent, catalog.StateBroken, catalog.StateUnknown, catalog.StatePending),
		Connected: s.Connected, BackendState: Words(s.BackendState), Name: Words(s.Name), IP: made(s.IP, bindLetters, wordMost),
		DNSName: named(s.DNSName, 253), Variant: Words(s.Variant), ServeOn: s.ServeOn,
	}
}

func (l Listing) Reported(reporter string) Listing {
	// invariant: a listing another computer answered is its own ports and
	// no other Mac's: the one Mac of it that computer calls its own is held
	// as the reporter's, and what it says of a third Mac, This Mac among
	// them, is hearsay and is dropped. Its node on the tailnet and its
	// verdict are built again the same way, its node's peers, serves and
	// client path left out.
	out := Listing{
		AllMachines: AllMachines{Schema: oneOf(l.AllMachines.Schema, ReservationsSchema, AllMachinesSchema)},
		Tailnet:     l.Tailnet.reported(),
		Verdict: verdict.Verdict{
			Tone:     oneOf(l.Verdict.Tone, verdict.OK, verdict.Warn, verdict.Bad, verdict.Plain, verdict.New),
			Sentence: Words(l.Verdict.Sentence), Line: Words(l.Verdict.Line),
		},
	}
	if macs := l.AllMachines.Macs; macs != nil {
		out.AllMachines.Macs = []MacPorts{}
		if own := slices.IndexFunc(macs, func(m MacPorts) bool { return m.ThisMac }); own >= 0 {
			out.AllMachines.Macs = append(out.AllMachines.Macs, macs[own].Reported(reporter))
		}
	}
	return out
}

func every[T any](in []T, build func(T) (T, bool)) []T {
	if in == nil {
		return nil
	}
	out := make([]T, 0, len(in))
	for _, v := range in {
		if built, ok := build(v); ok {
			out = append(out, built)
		}
	}
	return out
}

func made(s, letters string, most int) string {
	if len(s) > most || strings.Trim(s, letters) != "" {
		return ""
	}
	return s
}

func Name(s string) bool {
	// value: a word in the letters of a machine's name, as a report may name one.
	return named(s, nameMost) != ""
}

func named(s string, most int) string {
	if strings.HasPrefix(s, "-") || strings.HasPrefix(s, ".") {
		return ""
	}
	return made(s, nameLetters, most)
}

func oneOf[T comparable](v T, words ...T) T {
	var none T
	if slices.Contains(words, v) {
		return v
	}
	return none
}

func answer(a Answer) Answer {
	if a == Answers || a == Starting {
		return a
	}
	return Unreachable
}

func port(n int) int {
	if n < 1 || n > portMost {
		return 0
	}
	return n
}

func count(n int) int { return max(0, n) }
