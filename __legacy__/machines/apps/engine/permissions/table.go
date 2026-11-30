package permissions

import (
	"slices"

	"github.com/jterrazz/studio-station/apps/engine/catalog"
	"github.com/jterrazz/studio-station/apps/engine/core/finding"
)

type ID string

// value: the permissions, each a consent macOS gives Spwn, which Spwn can
// ask for and read but never give itself (ADR-105); the table is closed.
const (
	LocalNetwork  ID = "local-network"
	OpenAtLogin   ID = "open-at-login"
	Notifications ID = "notifications"
	TouchID       ID = "touch-id"
	Automation    ID = "automation"
	Folders       ID = "folders"
)

func (ID) Enum() []string {
	return []string{string(LocalNetwork), string(OpenAtLogin), string(Notifications), string(TouchID), string(Automation), string(Folders)}
}

// value: the owner's sentence for Local Network: the row's own, and the
// bundle's NSLocalNetworkUsageDescription macOS shows in its prompt, which
// the architecture suite holds equal byte for byte.
const (
	LocalNetworkSentence = "Spwn reaches the VMs it runs on this Mac and your Macs nearby."
)

type Reader string

// invariant: who can read a permission's state: macOS tells it only to the
// process it charges, so what the engine does not hold is told to it by the
// app that does (permissions.report) and kept as told, and what no process
// can read before its first use stays unknown.
const (
	ReadByEngine  Reader = "engine"
	ReadByWindow  Reader = "window"
	ReadByMenuBar Reader = "menu-bar"
	ReadByNoOne   Reader = "no-one"
)

func (Reader) Enum() []string {
	return []string{string(ReadByEngine), string(ReadByWindow), string(ReadByMenuBar), string(ReadByNoOne)}
}

type Grant string

// invariant: how macOS gives a permission: at Spwn's ask, once, after which
// only System Settings moves it; or at each use, where nothing is asked
// before the owner's own gesture.
const (
	GrantAtAsk Grant = "ask"
	GrantAtUse Grant = "at-use"
)

func (Grant) Enum() []string { return []string{string(GrantAtAsk), string(GrantAtUse)} }

const menuBar = "Spwn Menu"

// invariant: one row of the table; a row with no `blocks` is one Spwn does
// not need, so its absence is never a finding, and a row with no `pane` has
// none the window may open yet.

type entry struct {
	word, sentence, blocks, settings, pane, holder string
	reader                                         Reader
	grant                                          Grant
	states                                         []State
}

func (id ID) entry() entry {
	switch id {
	case LocalNetwork:
		return entry{
			word: "Local Network", sentence: LocalNetworkSentence, blocks: "its VMs are unreachable",
			settings: "Privacy & Security > Local Network", pane: catalog.PaneLocalNetwork,
			reader: ReadByEngine, grant: GrantAtAsk,
			states: []State{Approved, Refused, Checking, CannotAskHere, Unknown},
		}
	case OpenAtLogin:
		return entry{
			word: "Open at login", sentence: "Spwn opens when you log in, in the menu bar.",
			settings: "General > Login Items", holder: catalog.WindowName,
			reader: ReadByWindow, grant: GrantAtAsk,
			states: []State{Approved, Refused, NotAsked, Unknown},
		}
	case Notifications:
		return entry{
			word: "Notifications", sentence: "Spwn tells you when a long act ends or needs you.",
			settings: "Notifications", holder: menuBar,
			reader: ReadByMenuBar, grant: GrantAtAsk,
			states: []State{Approved, Refused, NotAsked, Unknown},
		}
	case TouchID:
		return entry{
			word: "Touch ID", sentence: "Touch ID, or your login password, confirms each password or key that leaves this Mac.",
			settings: "Touch ID & Password",
			reader:   ReadByEngine, grant: GrantAtUse,
			states: []State{Approved, CannotAskHere, Unknown},
		}
	case Automation:
		return entry{
			word: "Automation", sentence: "The menu bar opens Terminal with a line typed for you.",
			settings: "Privacy & Security > Automation", holder: menuBar,
			reader: ReadByNoOne, grant: GrantAtUse,
			states: []State{Unknown},
		}
	case Folders:
		return entry{
			word: "Files and Folders", sentence: "A VM can read the folder you share with it.",
			settings: "Privacy & Security > Files and Folders",
			reader:   ReadByNoOne, grant: GrantAtUse,
			states: []State{Unknown},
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

func (id ID) ReadBy() Reader { return id.entry().reader }

func (id ID) Reports(s State) bool {
	// invariant: an app tells the engine only what macOS told it of a
	// permission it holds: approved, refused, or not asked yet. The engine's
	// own reads and its judgements (checking, cannot ask here, unknown) are
	// never taken from outside.
	e := id.entry()
	told := e.reader == ReadByWindow || e.reader == ReadByMenuBar
	return told && slices.Contains([]State{Approved, Refused, NotAsked}, s) && slices.Contains(e.states, s)
}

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
	ReadBy   Reader `json:"read_by"`
	Grant    Grant  `json:"grant"`
	Reason   string `json:"reason,omitempty"`
	Fix      Fix    `json:"fix"`
}

type Listing struct {
	// value: every permission of one Mac, in the table's order.
	Mac  string `json:"mac"`
	Rows []Row  `json:"rows"`
}

func ListingOf(mac string, reads Reads, bundled bool) Listing {
	// value: a Mac's permissions as its engine reads them or was told
	// them, each held by the process macOS charges with it.
	out := Listing{Mac: mac}
	for _, name := range ID("").Enum() {
		out.Rows = append(out.Rows, rowOf(ID(name), mac, reads.Of(ID(name)), bundled))
	}
	return out
}

func rowOf(id ID, mac string, s State, bundled bool) Row {
	// invariant: a refused row's fix is System Settings, since macOS asks
	// no more; the others owe none.
	e := id.entry()
	row := Row{ID: id, State: s, Holder: HolderOf(id, bundled), Required: id.Required(), Sentence: e.sentence, ReadBy: e.reader, Grant: e.grant, Reason: Reason(id, s)}
	switch {
	case s == Refused:
		fix := FixOf(id, mac, bundled, true)
		row.Fix = Fix{FixJSON: fix.JSON()}
		if fix.Pane != "" {
			row.Fix.Pane = &fix.Pane
		}
	case s == CannotAskHere && id == LocalNetwork:
		row.Fix = Fix{FixJSON: finding.Fix{Path: Restart(mac)}.JSON()}
	}
	return row
}
