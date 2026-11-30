package documenttest_test

import (
	"encoding/json"
	"go/ast"
	"go/parser"
	"go/token"
	"os"
	"path/filepath"
	"slices"
	"strings"
	"testing"

	"spwn.sh/core/engine/specs/documenttest"
	"spwn.sh/core/kernel/page"
)

// value: the unexported method each closed list of a document is marked by in the kernel, and where the kernel's
// page is written.
var (
	marks      = []string{"action", "block", "cell", "control", "part", "preview", "reading"}
	kernelPage = filepath.Join("..", "..", "..", "kernel", "page")
)

// invariant: the kit reads every kind the kernel declares, and no other: a kind added to the kernel and not to the
// kit fails here, before a document holding it is read as nothing.
func TestTheKitReadsEveryKindTheKernelDeclares(t *testing.T) {
	entries, err := os.ReadDir(kernelPage)
	if err != nil {
		t.Fatal(err)
	}
	var declared []string
	for _, entry := range entries {
		if entry.IsDir() || !strings.HasSuffix(entry.Name(), ".go") || strings.HasSuffix(entry.Name(), "_test.go") {
			continue
		}
		file, err := parser.ParseFile(token.NewFileSet(), filepath.Join(kernelPage, entry.Name()), nil, parser.SkipObjectResolution)
		if err != nil {
			t.Fatal(err)
		}
		for _, decl := range file.Decls {
			method, isFunc := decl.(*ast.FuncDecl)
			if !isFunc || method.Recv == nil || !slices.Contains(marks, method.Name.Name) {
				continue
			}
			if receiver, isIdent := method.Recv.List[0].Type.(*ast.Ident); isIdent {
				declared = append(declared, receiver.Name)
			}
		}
	}
	slices.Sort(declared)
	if read := documenttest.Kinds(); !slices.Equal(read, declared) {
		t.Errorf("the kit reads %v, and the kernel declares %v", read, declared)
	}
}

func TestADocumentIsReadBackAsItWasWritten(t *testing.T) {
	of := 64.0
	ask := page.Ask{Call: "example.set", Label: "On", Weight: "plain", Target: "dev", Arguments: map[string]string{"mode": "on"}, Asks: page.Asks{Kind: page.AsksYes}}
	written := page.Document{
		Says:    "Every kind.",
		Actions: []page.Button{ask, page.Open{Label: "See", Page: "machine/disk", Weight: "primary"}},
		Scope:   &page.Pick{Options: []page.Option{{ID: "all", Label: "All"}}, Picked: "all"},
		Blocks: []page.Block{
			page.Notice{Title: "Full", Detail: "2 GB left.", Tone: page.Warn, Action: page.Open{Label: "See", Page: "machine/disk", Weight: "plain"}},
			page.Tiles{Tiles: []page.Tile{
				{Title: "Used", Reads: page.Measured{Amount: page.Quantity{Value: 21, Unit: page.Gigabytes, Of: &of}}, Series: &page.Series{Ceiling: 100, Measure: 1, Points: []float64{1, 2}}},
				{Title: "Images", Reads: page.Said{Words: "not read"}},
			}},
			page.Briefs{None: "Nothing."},
			page.Table{None: "No job.", Columns: []string{"a", "b", "c", "d", "e", "f", "g", "h", "i"}, Aside: page.Badge{Text: "3", Tone: page.Plain}, Rows: [][]page.Cell{{
				page.Pressed{Action: ask},
				page.Amount{Amount: page.Quantity{Value: 2, Unit: page.Count}},
				page.Meter{Amount: page.Quantity{Value: 40, Unit: page.Percent}, Measure: 2},
				page.Spark{Amount: page.Quantity{Value: 1, Unit: page.Megabytes}, Series: page.Series{Points: []float64{1}}},
				page.Instant{At: "2026-11-30T00:00:00Z"},
				page.Badge{Text: "ok", Tone: page.OK},
				page.Duration{Seconds: 60},
				page.Named{Label: "dev", Mark: "machine", Opens: "machine/dev"},
				page.Text{Text: "quiet", Quiet: true},
			}}},
			page.Cards{Title: "Machines", Cards: []page.Card{
				{Label: "dev", Mark: "machine", Line: "up", Preview: page.Rest{At: "2026-11-30T00:00:00Z", Says: "idle", State: "running"}, Figures: []page.Figure{{Title: "CPU", Reads: page.Said{Words: "low"}}}},
				{Label: "lab", Mark: "machine", Preview: page.Screen{At: "2026-11-30T00:00:00Z"}},
				{Label: "box", Mark: "machine", Preview: page.Trend{Measured: "cpu", Span: 60, Series: page.Series{Points: []float64{3}}}},
				{Label: "Ports", Mark: "arrows", Switch: &page.Switch{On: true, Press: ask}},
				{Label: "Tokens", Mark: "shapes", Opens: "x", Preview: page.Swatches{Colours: []string{"blue"}, Says: "1 colour"}},
				{Label: "Marks", Mark: "pack", Preview: page.Glyphs{Marks: []string{"grid"}, Says: "1 mark"}},
				{Label: "Boards", Mark: "image", Preview: page.Sketch{Says: "1 kept"}},
			}},
			page.List{Title: "a.spec", Aside: page.Badge{Text: "1 failing", Tone: page.Bad}, Items: []page.Item{
				{Label: "Given a tree", Tone: page.OK},
				{Label: "Then it shows 4", Tone: page.Bad, Value: page.Badge{Text: "saw 5", Tone: page.Bad}},
			}},
			page.Shares{Parts: []page.Share{{Label: "Apps", Amount: page.Quantity{Value: 8, Unit: page.Gigabytes}}}, Rest: page.Share{Label: "Free", Amount: page.Quantity{Value: 56, Unit: page.Gigabytes}}},
			page.Code{Title: "Machinefile", Lines: []page.Written{{Change: page.LineAdded, Text: "bat"}}},
			page.Holds{Title: "Holds", Rows: []page.Held{{Label: "apps", Parts: []page.Part{page.Chip{Label: "bat", Mark: "app"}, page.Word{Text: "and"}}}}},
			page.Split{Main: []page.Block{page.Words{Title: "About", Text: "It."}}, Side: []page.Block{page.Facts{Title: "Facts", Facts: []page.Fact{{Label: "Since", Value: page.Text{Text: "an hour"}}}}}},
			page.Browser{None: "No file.", Sought: page.Sought{Label: "Find"}, Rows: []page.Twig{{ID: "a", Label: "a", Deep: 1}}, Beside: page.Panel{Label: "a", Mark: "file", Blocks: []page.Block{page.Words{Title: "A", Text: "a"}}}},
			page.Steps{Title: "Pair", Foot: "1 of 1", Steps: []page.Stage{{Label: "One", Opens: "x", Current: true}}, On: page.Stepped{Label: "One", Field: &page.Field{Argument: "name", Label: "Name"}}},
			page.Form{Title: "Settings", Rows: []page.Setting{
				{Label: "Mode", Control: page.Choice{Options: []page.Choosing{{Action: ask, Picked: true}, {Action: page.Open{Label: "Off", Page: "x", Weight: "plain"}}}}},
				{Label: "Lid", Control: page.Switch{On: true, Press: ask}},
			}},
		},
	}
	if err := written.Sound(); err != nil {
		t.Fatal(err)
	}
	raw, err := json.Marshal(written)
	if err != nil {
		t.Fatal(err)
	}
	read, err := documenttest.Document(raw)
	if err != nil {
		t.Fatal(err)
	}
	again, err := json.Marshal(read)
	if err != nil {
		t.Fatal(err)
	}
	if string(again) != string(raw) {
		t.Errorf("the document is read back as\n%s\nwant\n%s", again, raw)
	}
}

func TestWhatTheKernelHasNoPlaceForIsRefused(t *testing.T) {
	for name, c := range map[string]struct{ raw, want string }{
		"a key of no field":  {`{"says":"It.","blocks":[{"kind":"table","titel":"Jobs"}]}`, "document.blocks[0].table: the kernel has no place for [titel]"},
		"a kind of no list":  {`{"says":"It.","blocks":[{"kind":"chart"}]}`, `document.blocks[0]: the kind "chart" is none of page.Block`},
		"a value of no kind": {`{"says":"It.","actions":[{"label":"Go"}]}`, "document.actions[0]: says no kind"},
	} {
		if _, err := documenttest.Document([]byte(c.raw)); err == nil || err.Error() != c.want {
			t.Errorf("%s: it says %v, want %q", name, err, c.want)
		}
	}
}
