package permissions

import (
	"github.com/jterrazz/studio-station/apps/engine/catalog"
	"github.com/jterrazz/studio-station/apps/engine/core/finding"
	"github.com/jterrazz/studio-station/apps/engine/core/machine"
	"github.com/jterrazz/studio-station/apps/engine/core/section"
)

func Holder(bundled bool) string {
	// value: the name macOS's alert and row give a Mac's engine: Spwn.app's
	// when the app carries it (ADR-073, mode A), the bare binary's file
	// otherwise (mode B).
	if bundled {
		return catalog.WindowName
	}
	return catalog.StationBinary
}

func HolderOf(id ID, bundled bool) string {
	// invariant: the process macOS charges with a permission: the app the
	// table names for it, else the engine, since it is the engine's own
	// act.
	if holder := id.entry().holder; holder != "" {
		return holder
	}
	return Holder(bundled)
}

func NotApproved(id ID, mac string, bundled bool) string {
	return mac + " has not approved " + HolderOf(id, bundled) + " for " + id.Word()
}

func Gesture(id ID, mac string, bundled bool) string {
	// value: the one gesture that lifts a refusal, on the Mac itself, named
	// by its name: the engine that words it may be another Mac's, so the
	// app approved is the one that Mac's engine runs as.
	return "approve " + HolderOf(id, bundled) + " on " + mac + "'s screen, or in System Settings > " + id.entry().settings
}

func (id ID) Title() string { return id.Word() + " not approved" }

func (id ID) Refusal() string { return "the Mac has not approved Machines for " + id.Word() }

func Reason(id ID, s State) string {
	// invariant: a row that is not macOS's answer says why in one sentence,
	// so no reader takes an unread permission for a given one.
	switch s {
	case Unknown:
		switch id.entry().reader {
		case ReadByEngine:
			if id == LocalNetwork {
				return "not read yet: the engine reads it when you ask, or when macOS refuses it one of its VMs"
			}
			return "the engine's read could not tell"
		case ReadByWindow:
			return "Spwn's window reads it, and has told this engine nothing yet"
		case ReadByMenuBar:
			return "the menu bar reads it, and has told this engine nothing yet"
		case ReadByNoOne:
			return "macOS tells nothing before its first use, and asks then"
		}
	case CannotAskHere:
		if id == LocalNetwork {
			return WhyNotAsked(id, true)
		}
		return "no one can confirm at this Mac's screen: it has no session there, or no login password"
	case Approved, Refused, Checking, NotAsked:
	}
	return ""
}

func FixOf(id ID, mac string, bundled, own bool) finding.Fix {
	// invariant: a refusal is lifted on the Mac itself: its pane opens only
	// for the Mac this engine runs on, and another Mac's fix is the
	// sentence that says to approve it on that Mac's screen.
	fix := finding.Fix{Path: Gesture(id, mac, bundled)}
	if own {
		fix.Pane = id.entry().pane
	}
	return fix
}

func Lacks(id ID, mac string, s State, bundled bool) string {
	// invariant: an engine started over ssh is never said refused: macOS
	// was not asked and cannot be, so the sentence names the ssh start.
	if s == CannotAskHere {
		return mac + "'s engine was started over ssh, where macOS gives it no " + id.Word() + ": " + id.Blocks()
	}
	return NotApproved(id, mac, bundled) + ": " + id.Blocks()
}

func Restart(mac string) string {
	return "start its engine again from " + mac + "'s own session, not over ssh: station engine restart"
}

func Findings(l Listing, ref machine.Ref, subject string, bundled, own bool) []finding.Finding {
	// invariant: every permission Spwn needs and a Mac's engine reads
	// missing is a finding of that Mac, in the table's order; one Spwn can
	// do without is said by its row alone.
	var out []finding.Finding
	for _, r := range l.Rows {
		if !r.Required || !r.State.Missing() {
			continue
		}
		fix := FixOf(r.ID, l.Mac, bundled, own)
		if r.State == CannotAskHere {
			fix = finding.Fix{Path: Restart(l.Mac)}
		}
		out = append(out, finding.Finding{Machine: ref, Section: section.Overview, Severity: finding.NeedsALook, Subject: subject, Text: Lacks(r.ID, l.Mac, r.State, bundled), Fix: fix})
	}
	return out
}
