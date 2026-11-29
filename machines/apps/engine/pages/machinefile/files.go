package machinefile

import (
	"github.com/jterrazz/studio-station/apps/engine/catalog"
	"github.com/jterrazz/studio-station/apps/engine/machinefile"
	"github.com/jterrazz/studio-station/apps/engine/page"
	"github.com/jterrazz/studio-station/apps/engine/pages"
)

func shelves() []struct {
	shelf machinefile.Shelf
	title string
} {
	return []struct {
		shelf machinefile.Shelf
		title string
	}{{machinefile.ShelfYours, "Yours"}, {machinefile.ShelfMixin, "Mixins"}, {machinefile.ShelfShipped, "Shipped"}}
}

func makes(h *machinefile.Head) (kind, os string) {
	if h == nil {
		return "mixin", ""
	}
	return string(h.Kind), string(h.System.OS)
}

func markOfTone(tone string) (page.Mark, page.Reason) {
	switch tone {
	case "warn":
		return page.Attention, page.Differs
	case "ok":
		return page.OK, ""
	case "bad":
		return page.Broken, page.Failing
	}
	return page.Unjudged, ""
}

// value: the shared source a machine reads, as its preference names it:
// its name, its git url, and the folder of the repository its layout is
// under, empty for its root.

type Source struct {
	Name   string `json:"name"`
	URL    string `json:"url"`
	Folder string `json:"folder,omitempty"`
}

func sourceSection(s Source) page.Section {
	name, url := page.Fact{Key: "name", Value: page.Text(s.Name)}, page.Fact{Key: "url", Value: page.Text(s.URL)}
	items := []page.Item{{Fact: &name}, {Fact: &url}}
	if s.Folder != "" {
		folder := page.Fact{Key: "folder", Value: page.Text(s.Folder)}
		items = append(items, page.Item{Fact: &folder})
	}
	return page.Section{ID: "source", Title: "Shared source", Uncounted: true, Items: items}
}

func Files(files []machinefile.FileView, sentence string, source *Source, thisMac page.Context) page.Page {
	// value: one section per shelf, yours then the mixins then the shipped
	// files, one row per Machinefile: what it makes, where it is read, and
	// how its machines stand with it; the page's verdict under the first;
	// then the shared source this machine reads, when it reads one.
	cols := []page.Column{{Key: "name", Kind: page.KindListing, Keep: 100}, {Key: "makes", Label: "makes", Kind: page.KindText, Keep: 50}, {Key: "origin", Label: "from", Kind: page.KindText, Keep: 40}}
	var sections []page.Section
	for _, sh := range shelves() {
		s := page.Section{ID: string(sh.shelf), Title: sh.title, Columns: cols}
		for _, f := range files {
			if f.Shelf != sh.shelf {
				continue
			}
			mark, reason := markOfTone(string(f.Verdict.Tone))
			row := page.Row{ID: f.Name, Label: f.Name, Mark: mark, Reason: reason, Detail: page.Text(f.Verdict.Sentence), Cells: []page.Value{page.Texts(makes(f.Head)), page.Text(string(f.Origin))}}
			s.Items = append(s.Items, page.Item{Row: &row})
		}
		if len(s.Items) > 0 {
			sections = append(sections, s)
		}
	}
	if len(sections) == 0 {
		sections = append(sections, page.Section{ID: "machinefiles", Title: "Machinefiles", Items: []page.Item{{Empty: &page.Empty{Text: "no Machinefile is read here"}}}})
	}
	sections[0].Caption = []page.Value{page.Text(sentence)}
	if source != nil {
		sections = append(sections, sourceSection(*source))
	}
	return page.Seal(page.Page{ID: ID, Command: "machinefile", Context: thisMac, Sections: sections})
}

type FollowerJSON struct {
	Machine string `json:"machine"`
	Mac     string `json:"mac"`
	State   string `json:"state"`
}

type FileRowJSON struct {
	Name      string         `json:"name"`
	Shelf     string         `json:"shelf"`
	Origin    string         `json:"origin"`
	Path      string         `json:"path"`
	Kind      string         `json:"kind"`
	OS        string         `json:"os"`
	Followers []FollowerJSON `json:"followers"`
	Verdict   string         `json:"verdict"`
	Tone      string         `json:"tone"`
}

type FilesJSON struct {
	Schema  string        `json:"schema"`
	Files   []FileRowJSON `json:"files"`
	Verdict string        `json:"verdict"`
	Tone    string        `json:"tone"`
	// value: the shared source this machine reads; left out when it reads
	// none.
	Source *Source `json:"source,omitempty"`
}

func FilesContract(schema string, files []machinefile.FileView, sentence, tone string, source *Source) FilesJSON {
	body := FilesJSON{Schema: schema, Files: []FileRowJSON{}, Verdict: sentence, Tone: tone, Source: source}
	for _, f := range files {
		kind, os := makes(f.Head)
		row := FileRowJSON{Name: f.Name, Shelf: string(f.Shelf), Origin: string(f.Origin), Path: f.Path, Kind: kind, OS: os, Followers: []FollowerJSON{}, Verdict: f.Verdict.Sentence, Tone: string(f.Verdict.Tone)}
		for _, w := range f.Followers {
			row.Followers = append(row.Followers, FollowerJSON{Machine: w.Machine, Mac: w.Mac, State: string(w.State)})
		}
		body.Files = append(body.Files, row)
	}
	return body
}

func SourceAdded(s Source, already bool, thisMac page.Context) page.Page {
	// invariant: an add says the source this machine now reads and from
	// where, or that it read that very source already.
	said := "added"
	if already {
		said = "already read here: nothing changed"
	}
	row := pages.Done(s.Name, catalog.StateOK, "")
	row.Detail = page.Texts(said, s.URL)
	if s.Folder != "" {
		row.Detail = page.Texts(said, s.URL, "folder "+s.Folder)
	}
	return pages.Outcome("machinefile add", thisMac, nil, []page.Row{row}, "source")
}

func SourceForgotten(s Source, thisMac page.Context) page.Page {
	// invariant: a forget says what it left: a clone made of the source
	// stays in the cache, the owner's to delete.
	row := pages.Done(s.Name, catalog.StateOK, "")
	row.Detail = page.Texts("forgotten", "a clone made of it stays in Machines' cache, under sources/"+s.Name)
	return pages.Outcome("machinefile forget", thisMac, nil, []page.Row{row}, "source")
}
