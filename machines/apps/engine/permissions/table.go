package permissions

import (
	"github.com/jterrazz/studio-station/apps/engine/catalog"
	"github.com/jterrazz/studio-station/apps/engine/core/finding"
)

type ID string

// value: the permissions, each a consent macOS gives Spwn, which Spwn can
// ask for and read but never give itself (ADR-105); the table is closed.
const (
	LocalNetwork ID = "local-network"
)

func (ID) Enum() []string { return []string{string(LocalNetwork)} }

// value: the owner's sentence for Local Network: the row's own, and the
// bundle's NSLocalNetworkUsageDescription macOS shows in its prompt, which
// the architecture suite holds equal byte for byte.
const (
	LocalNetworkSentence = "Spwn reaches the VMs it runs on this Mac and your Macs nearby."
)

// invariant: one row of the table; a row with no `blocks` is one Spwn does
// not need, so its absence is never a finding.

type entry struct {
	word, sentence, blocks, settings, pane string
	states                                 []State
}

func (id ID) entry() entry {
	if id == LocalNetwork {
		return entry{
			word: "Local Network", sentence: LocalNetworkSentence, blocks: "its VMs are unreachable",
			settings: "Privacy & Security > Local Network", pane: catalog.PaneLocalNetwork,
			states: []State{Approved, Refused, Checking, Unknown},
		}
	}
	return entry{word: string(id)}
}

func (id ID) Word() string { return id.entry().word }

func (id ID) Sentence() string { return id.entry().sentence }

func (id ID) Required() bool {
	// value: whether part of Spwn's work stops without it; Spwn runs all
	// the same.
	return id.entry().blocks != ""
}

func (id ID) Blocks() string { return id.entry().blocks }

func (id ID) States() []State { return id.entry().states }

type Fix struct {
	// invariant: the fix as every document carries it (finding.FixJSON, its
	// three ways null when unset), and the System Settings pane that holds
	// it, said only while one is owed.
	finding.FixJSON
	Pane *string `json:"pane,omitempty"`
}

type Row struct {
	// value: one permission of a Mac: its state, the process macOS charges
	// with it, whether Spwn needs it, what it enables, and the gesture that
	// moves it, its three ways null while none is owed.
	ID       ID     `json:"id"`
	State    State  `json:"state"`
	Holder   string `json:"holder"`
	Required bool   `json:"required"`
	Sentence string `json:"sentence"`
	Fix      Fix    `json:"fix"`
}

type Listing struct {
	// value: every permission of one Mac, in the table's order.
	Mac  string `json:"mac"`
	Rows []Row  `json:"rows"`
}

func ListingOf(mac string, reads Reads, bundled bool) Listing {
	// value: a Mac's permissions as its engine reads them, each held by the
	// app that carries the engine or by the bare binary.
	out := Listing{Mac: mac}
	for _, name := range ID("").Enum() {
		out.Rows = append(out.Rows, rowOf(ID(name), mac, reads.Of(ID(name)), bundled))
	}
	return out
}

func rowOf(id ID, mac string, s State, bundled bool) Row {
	// invariant: a refused row's fix is the pane, since macOS asks no more;
	// the others owe none.
	row := Row{ID: id, State: s, Holder: Holder(bundled), Required: id.Required(), Sentence: id.Sentence()}
	if s == Refused {
		fix := FixOf(id, mac, bundled, true)
		row.Fix = Fix{FixJSON: fix.JSON(), Pane: &fix.Pane}
	}
	return row
}
