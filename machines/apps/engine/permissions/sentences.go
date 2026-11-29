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

func NotApproved(id ID, mac string, bundled bool) string {
	return mac + " has not approved " + Holder(bundled) + " for " + id.Word()
}

func Gesture(id ID, mac string, bundled bool) string {
	// value: the one gesture that lifts a refusal, on the Mac itself, named
	// by its name: the engine that words it may be another Mac's, so the
	// app approved is the one that Mac's engine runs as.
	return "approve " + Holder(bundled) + " on " + mac + "'s screen, or in System Settings > " + id.entry().settings
}

func (id ID) Title() string { return id.Word() + " not approved" }

func (id ID) Refusal() string { return "the Mac has not approved Machines for " + id.Word() }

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

func Lacks(id ID, mac string, bundled bool) string {
	return NotApproved(id, mac, bundled) + ": " + id.Blocks()
}

func Findings(l Listing, ref machine.Ref, subject string, bundled, own bool) []finding.Finding {
	// invariant: every permission Spwn needs and a Mac's engine reads
	// missing is a finding of that Mac, in the table's order; one Spwn can
	// do without is said by its row alone.
	var out []finding.Finding
	for _, r := range l.Rows {
		if r.Required && r.State.Missing() {
			out = append(out, finding.Finding{Machine: ref, Section: section.Overview, Severity: finding.NeedsALook, Subject: subject, Text: Lacks(r.ID, l.Mac, bundled), Fix: FixOf(r.ID, l.Mac, bundled, own)})
		}
	}
	return out
}
