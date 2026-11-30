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
	// value: the space an extension adds a capability to; empty for every other unit.
	Space string
}

// value: the folders of what is replaced whose every entry is an old unit the map answers for, one line each.
var Replaced = []string{Legacy, Legacy + "/apps", Legacy + "/machines", Legacy + "/machines/apps", Legacy + "/machines/apps/engine", Legacy + "/packages"}

// value: the one line the map owes the website: where its code is, and that this design gives it no unit.
const NoWebsite = "No website is designed for now. The site behind spwn.sh is the code of its own repository, `spwn-web`: it has no unit on this map and no home in this design, until one is asked for."

// value: every unit of the skeleton, zone after zone in the order the product lists them: the bricks of a zone, the
// faces of a program under it, the kinds of a source, then the units of the folders beside the zones.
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
		if zone.Status == "outline" {
			listing[zonePath] = append(listing[zonePath], Listed{Path: zonePath, Kind: t.Kind(zonePath), Status: zone.Status, Purpose: zone.Purpose, DecidedBy: zone.DecidedBy})
		}
		for _, brickPath := range t.brickPaths() {
			brick := t.Bricks[brickPath]
			if brick.Zone != zonePath {
				continue
			}
			unit := Listed{Path: brickPath, Kind: t.Kind(brickPath), Status: brick.Status, Purpose: brick.Purpose, Contributes: brick.Contributes(), DecidedBy: brick.DecidedBy}
			if brick.Extension != nil {
				unit.Space = brick.Extension.Space
			}
			listing[zonePath] = append(listing[zonePath], unit)
			for _, name := range brick.Faces {
				face := t.Faces[brickPath+"/"+name]
				listing[zonePath] = append(listing[zonePath], Listed{Path: face.Path, Kind: "face", Status: face.Status, Purpose: face.Purpose, DecidedBy: face.DecidedBy})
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
		{"Where it is listed", "one line of `app/extensions.go`", "nowhere: its folder is enough; the effect of a setting, by one line of `store/store.go`"},
		{"Its API", "`core/extension`: the value `extension.Extension`, each field a concept", "`core/plugin`: the manifest `plugin.Manifest`, each key a contribution point, and `plugin.Effect` for its code"},
		{"Where its API is read", "`docs/reference/extension-api.md`, generated", "`docs/reference/plugin-manifest.md`, generated"},
		{"What it may import", "`core/extension`, the standard library, itself", "nothing: it is a manifest; an effect, `core/plugin` and the standard library"},
		{"What it can give", "calls, tabs, checks, keys of a Machinefile, a kind of what a plugin can hold, a section of the configuration; never the plugins themselves", "one manifest: an app with its methods, settings, skills, the plugins it requires; and for a setting that needs code, one effect"},
		{"How it is removed", "its folder and its line", "its folder; with an effect, its folder and its line"},
		{"What holds the border", "an extension never has the name of a plugin, and imports the API of extensions alone", "a plugin never imports the API of extensions, the kernel, an extension or a brick, and its manifest holds no key its API does not have"},
	}))
	b.WriteString("\nThe store holds four sizes that nest, each read alone and each one file, `<kind>/<name>.yaml`: an image, what a machine starts from; a plugin; a plugin pack, a set of plugins grouped by what they are for; a template, an image and packs. A name goes downward only: a template names an image and packs, a pack names plugins, a plugin names the plugins it requires, each as `'@spwn/<name>'`, since a bare name is always a file of the owner.\n")
	return b.String()
}

// value: where test-only code lives, in three lines, and why Go marks it with a folder named `specs`: for the page of
// the borders.
func TestOnly() string {
	var b strings.Builder
	b.WriteString("## Where test-only code lives\n\nNothing that exists only for tests sits unmarked among product code. In Go the mark is a folder named `" + marker + "`; a TypeScript member keeps `__tests__/`, `__fixtures__/` and `__expected__/`.\n\n")
	b.WriteString("1. The test of a file is `x_test.go` beside it; the outcomes of a unit are in its `specs/` folder.\n")
	b.WriteString("2. Everything else that exists only for tests (a fake, the suite of a contract, a stand-in, a kit) lives under the `specs/` of its owner; what several units share lives under the `specs/` of the root, and the fake systems are `specs/systems/`.\n")
	b.WriteString("3. Product code never imports a path that holds a `specs` folder, and a fake, a kit or a stand-in anywhere else fails.\n")
	b.WriteString("\nGo cannot take `__tests__`: its tools skip every folder whose name begins with `_` or `.` ([what `./...` matches](https://pkg.go.dev/cmd/go#hdr-Package_lists_and_patterns)), and a test sits in the folder of the code it tests ([where `go test` finds a test](https://pkg.go.dev/cmd/go#hdr-Test_packages)), so a test under `__tests__` would never run.\n")
	b.WriteString("\nTwo rules hold it: \"product code never imports test code\" and \"test-only code lives in the marked places\". The second reads names exactly: a folder whose name is `fake` or `standin`, and a folder of Go named with a name that ends in `test` which proofs alone import, are test-only wherever they are; a product folder called `latest` is not.\n")
	return b.String()
}

// value: where the test system stands, for the map: what is designed, what landed, what is next, and what waits for
// the owner's word.
const TestSystem = "## The test system\n\n" +
	"The test system is designed: programs a machine runs are answered in proofs by models written here, in `specs/systems`, and every answer a model gives is attested by a run on a real system.\n\n" +
	"- **Landed (S0)**: test-only code is under a folder named `specs`, in each unit and at the root, held by two rules.\n" +
	"- **Landed (S1, its fast half)**: three programs modelled, `git config`, `mkdir -p` and `rm -f`, on a fake Ubuntu and a fake macOS, with its cases and the list of the cases not attested yet; `effecttest.Run`, the one run a case of a manifest that claims an effect is judged by, which proved `git-signing` wrong, on a fresh machine and on one that already held its keys, then right; a case is attested or pending, and a proof reaches no real machine and no network, each a rule.\n" +
	"- **Next (S1, its real half)**: one real run in a throwaway guest of each system, and its two attestations.\n\n" +
	"Four decisions wait for the owner's word, each with what is recommended:\n\n" +
	"1. The Go folder for test-only code: `specs/`, in each unit and at the root.\n" +
	"2. The system spec as a kind of the shared test framework: yes, extracted at the third step; the next step runs the kind for a command line behind a wrapper that enters a guest.\n" +
	"3. A release with cases not attested yet: refused; everything else is allowed locally.\n" +
	"4. Journeys per system: about five, a list, never a matrix.\n"

// value: a table as the formatter of the repository leaves it: every cell padded to the width of its column, counted in characters.
func table(head []string, rows [][]string) string {
	widths := make([]int, len(head))
	for _, row := range append([][]string{head}, rows...) {
		for i, cell := range row {
			widths[i] = max(widths[i], len([]rune(cell)), 3)
		}
	}
	var b strings.Builder
	line := func(cells []string, fill string) {
		for i, cell := range cells {
			b.WriteString("| " + cell + strings.Repeat(fill, widths[i]-len([]rune(cell))) + " ")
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
		if space := t.Zones[folder].Space; space != "" {
			fmt.Fprintf(&b, "The space `%s`, one of the three: %s.\n\n", space, strings.Join(threeSpaces, " <- "))
		}
		head := []string{"Unit", "Kind", "Status", "Purpose", "Contributes", "Code today"}
		spaced := t.Zones[folder].Extensions
		if spaced {
			head = slices.Insert(head, 3, "Space")
		}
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
			row := []string{"`" + unit.Path + "`", unit.Kind, status, unit.Purpose, unit.Contributes, code(from)}
			if spaced {
				row = slices.Insert(row, 3, unit.Space)
			}
			rows = append(rows, row)
		}
		b.WriteString(table(head, rows))
	}
	b.WriteString("\n" + TestSystem)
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
