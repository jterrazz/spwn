package skeleton

import (
	"fmt"
	"path"
	"slices"
	"strings"
)

// value: one unit of the skeleton, as the map lists it.
type Listed struct {
	Path        string
	Kind        string
	Status      string
	Purpose     string
	Contributes string
	DecidedBy   string
}

// value: the folders of what is replaced whose every entry is an old unit the map answers for, one line each.
var Replaced = []string{Legacy, Legacy + "/apps", Legacy + "/machines", Legacy + "/machines/apps", Legacy + "/machines/apps/engine", Legacy + "/packages"}

// value: the one line the map owes the website: where its code is, and that this design gives it no unit.
const NoWebsite = "No website is designed for now. The site behind spwn.sh is the code of its own repository, `spwn-web`: it has no unit on this map and no home in this design, until one is asked for."

// value: every unit of the skeleton, zone after zone in the order the product lists them: the bricks of a zone, the
// hosts of a program under it, the kinds of a shelf, then the units of the folders beside the zones.
func (t Tree) Listing() map[string][]Listed {
	listing := map[string][]Listed{}
	for _, zonePath := range t.Product.Zones {
		zone := t.Zones[zonePath]
		if zone.API {
			gives := "the concepts an extension gives"
			if zonePath == pluginAPI {
				gives = "the contribution points of a manifest, and what an effect is written with"
			}
			listing[zonePath] = append(listing[zonePath], Listed{Path: zonePath, Kind: "core", Status: "living", Purpose: zone.Purpose, Contributes: gives, DecidedBy: zone.DecidedBy})
		}
		for _, brickPath := range t.brickPaths() {
			brick := t.Bricks[brickPath]
			if brick.Zone != zonePath {
				continue
			}
			listing[zonePath] = append(listing[zonePath], Listed{Path: brickPath, Kind: t.Kind(brickPath), Status: brick.Status, Purpose: brick.Purpose, Contributes: brick.Contributes(), DecidedBy: brick.DecidedBy})
			for _, name := range brick.Hosts {
				host := t.Hosts[brickPath+"/"+name]
				listing[zonePath] = append(listing[zonePath], Listed{Path: host.Path, Kind: "host", Status: host.Status, Purpose: host.Purpose, DecidedBy: host.DecidedBy})
			}
		}
		for _, kind := range zone.Kinds {
			kindPath := zonePath + "/" + kind.Name
			var shown []string
			for _, entryPath := range t.entryPaths() {
				if path.Dir(entryPath) == kindPath {
					shown = append(shown, path.Base(entryPath))
				}
			}
			gives := "read by " + kind.Owner
			if len(shown) > 0 {
				gives += "; shown: " + strings.Join(shown, ", ")
			}
			listing[zonePath] = append(listing[zonePath], Listed{Path: kindPath, Kind: "kind", Status: kind.Status, Purpose: kind.Purpose, Contributes: gives, DecidedBy: kind.DecidedBy})
		}
		for _, file := range t.files(zonePath, func(name string) bool { return zone.Effects != nil && path.Base(name) == effectFile }) {
			listing[zonePath] = append(listing[zonePath], Listed{Path: path.Dir(file), Kind: "effect", Status: "living", Purpose: zone.Effects.Purpose, Contributes: "listed by " + zonePath + "/" + storesList, DecidedBy: zone.Effects.DecidedBy})
		}
	}
	for _, unitPath := range t.unitPaths() {
		unit := t.Units[unitPath]
		folder := path.Dir(unitPath)
		listing[folder] = append(listing[folder], Listed{Path: unitPath, Kind: folder, Status: unit.Status, Purpose: unit.Purpose, DecidedBy: unit.DecidedBy})
	}
	return listing
}

// value: the border between the two things that are added to the product, as one table, for the map and for the page
// of the borders.
func Split() string {
	var b strings.Builder
	b.WriteString("## Extension or plugin\n\nTwo things are added to the product, and they are never mixed. The question that tells them apart: does it add a capability to spwn (an extension), or is it something a machine can have (a plugin)?\n\n")
	b.WriteString(table([]string{"", "An extension", "A plugin of the store"}, [][]string{
		{"What it is", "a feature of spwn itself: it extends the engine and the window, and structures one big domain", "one installable thing a machine can have, by name: an app, settings, skills, or a mix of them"},
		{"Who writes it", "whoever grows the program; the list is short", "anyone; the list is long, and it is data"},
		{"Where it lives", "`extensions/<name>/`", "`store/plugins/<name>/`"},
		{"Where it is listed", "one line of `apps/spwn/extensions.go`", "nowhere: its folder is enough; the effect of a setting, by one line of `store/store.go`"},
		{"Its API", "`core/extension`: the value `extension.Extension`, each field a concept", "`core/plugin`: the manifest `plugin.Manifest`, each key a contribution point, and `plugin.Effect` for its code"},
		{"Where its API is read", "`docs/reference/extension-api.md`, generated", "`docs/reference/plugin-manifest.md`, generated"},
		{"What it may import", "`core/extension`, the standard library, itself", "nothing: it is a manifest; an effect, `core/plugin` and the standard library"},
		{"What it can give", "calls, tabs, checks, keys of a Machinefile, a kind of what a plugin can hold, a section of the configuration; never the plugins themselves", "one manifest: an app with its methods, settings, skills, the plugins it requires; and for a setting that needs code, one effect"},
		{"How it is removed", "its folder and its line", "its folder; with an effect, its folder and its line"},
		{"What holds the border", "an extension never has the name of a plugin, and imports the API of extensions alone", "a plugin never imports the API of extensions, the kernel, an extension or a brick, and its manifest holds no key its API does not have"},
	}))
	b.WriteString("\nThe store holds four sizes that nest, each read alone: an image, what a machine starts from; a plugin; a kit, a set of plugins for a use; a template, an image and kits. A name goes downward only: a template names an image and kits, a kit names plugins, a plugin names the plugins it requires.\n")
	return b.String()
}

// value: a table as the formatter of the repository leaves it: every cell padded to the width of its column.
func table(head []string, rows [][]string) string {
	widths := make([]int, len(head))
	for _, row := range append([][]string{head}, rows...) {
		for i, cell := range row {
			widths[i] = max(widths[i], len(cell), 3)
		}
	}
	var b strings.Builder
	line := func(cells []string, fill string) {
		for i, cell := range cells {
			b.WriteString("| " + cell + strings.Repeat(fill, widths[i]-len(cell)) + " ")
		}
		b.WriteString("|\n")
	}
	line(head, " ")
	line(make([]string, len(head)), "-")
	for _, row := range rows {
		line(row, " ")
	}
	return b.String()
}

func code(paths []string) string {
	quoted := make([]string, len(paths))
	for i, p := range paths {
		quoted[i] = "`" + p + "`"
	}
	return strings.Join(quoted, "<br>")
}

// value: what became of one old unit: the unit it moved to, the units it was split between, or why it was dropped.
func (t Tree) fate(p string) (string, string) {
	if origin, placed := t.Row(p); placed {
		shared := 0
		for _, other := range t.Origins {
			if other.Destination == origin.Destination && !strings.HasPrefix(other.Path+"/", p+"/") {
				shared++
			}
		}
		switch {
		case origin.Destination == Deleted:
			return "dropped", origin.Because
		case shared > 0:
			return "merged into", strings.TrimSuffix("`"+origin.Destination+"` "+origin.Because, " ")
		}
		return "moved to", strings.TrimSuffix("`"+origin.Destination+"` "+origin.Because, " ")
	}
	var destinations []string
	dropped := true
	for _, origin := range t.Origins {
		if strings.HasPrefix(origin.Path, p+"/") && !slices.Contains(destinations, origin.Destination) {
			destinations = append(destinations, origin.Destination)
			dropped = dropped && origin.Destination == Deleted
		}
	}
	slices.Sort(destinations)
	switch {
	case len(destinations) == 0:
		return "no row", ""
	case dropped:
		return "dropped", "piece by piece: see its rows"
	}
	destinations = slices.DeleteFunc(destinations, func(d string) bool { return d == Deleted })
	return "split between", code(destinations)
}

// value: the map: every unit of the skeleton by zone, then every old unit and what became of it. It is the one page
// that says where the code of each unit is before it moves.
func Map(t Tree) string {
	var b strings.Builder
	b.WriteString("# The map\n\nGenerated by `make skeleton-generate` from the declaration of every unit and from the migration map; never edited by hand.\n\n")
	b.WriteString("Every unit of the product is a folder. A `living` unit holds code that builds and is proved; an `outline` holds its README and its declaration, with the real names of what it will give, and nothing that runs. A unit marked `to confirm` was placed by the chair where the written vision points, and waits for the owner's word.\n\n")
	listing := t.Listing()
	folders := append(slices.Clone(t.Product.Zones), t.Product.Beside...)
	b.WriteString("## The count\n\n")
	var counts [][]string
	living, outline := 0, 0
	for _, folder := range folders {
		here := [2]int{}
		for _, unit := range listing[folder] {
			if unit.Status == "living" {
				here[0]++
			} else {
				here[1]++
			}
		}
		living, outline = living+here[0], outline+here[1]
		counts = append(counts, []string{"`" + folder + "`", fmt.Sprint(here[0]), fmt.Sprint(here[1])})
	}
	counts = append(counts, []string{"all", fmt.Sprint(living), fmt.Sprint(outline)})
	b.WriteString(table([]string{"Zone", "Living", "Outline"}, counts))
	b.WriteString("\n" + Split())
	for _, folder := range folders {
		fmt.Fprintf(&b, "\n## %s\n\n", folder)
		var rows [][]string
		for _, unit := range listing[folder] {
			var from []string
			for _, origin := range t.Origins {
				if origin.Destination == unit.Path {
					from = append(from, origin.Path)
				}
			}
			status := unit.Status
			if unit.DecidedBy != "" {
				status += ", to confirm"
			}
			rows = append(rows, []string{"`" + unit.Path + "`", unit.Kind, status, unit.Purpose, unit.Contributes, code(from)})
		}
		b.WriteString(table([]string{"Unit", "Kind", "Status", "Purpose", "Contributes", "Code today"}, rows))
	}
	b.WriteString("\n## What became of every old unit\n\nOne line per folder of the code set aside: where it moved, what it was merged into or split between, or why it was dropped. A rule fails when one has no line.\n\n")
	var rows [][]string
	for _, folder := range Replaced {
		for _, entry := range t.entries(folder) {
			p := folder + "/" + entry.Name()
			if slices.Contains(Replaced, p) || !entry.IsDir() {
				continue
			}
			became, where := t.fate(p)
			rows = append(rows, []string{"`" + p + "`", became, where})
		}
	}
	b.WriteString(table([]string{"Old unit", "Became", "Where, or why"}, rows))
	b.WriteString("\n" + NoWebsite + "\n")
	return b.String()
}
