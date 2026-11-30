package skeleton

import (
	"fmt"
	"io/fs"
	"path"
	"regexp"
	"slices"
	"strings"
)

var ruleD01 = Rule{ID: "D-01", Name: "a folder is its README and its declaration", Protects: "a reader learns what a unit is for from one sentence, and the sentence cannot drift from the declaration", Check: Tree.described}

var statuses = []string{"outline", "living"}

var languages = []string{"go", "typescript", "swift", "rust", "shell", "markdown"}

var // value: the one way a unit says its home was a choice the owner has not confirmed.
chair = "chair, to confirm"

var rings = []string{"vocabulary", "machinery"}

func formOf(status string, living form) form {
	if status == "outline" {
		return outlined
	}
	return living
}

// value: what is wrong with a declaration every unit makes: its status, and who placed it.
func (t Tree) declared(file, status, decidedBy string) []string {
	var v []string
	if !slices.Contains(statuses, status) {
		v = append(v, fmt.Sprintf("%s: status %q is not one of %v", file, status, statuses))
	}
	if decidedBy != "" && decidedBy != chair {
		v = append(v, fmt.Sprintf("%s: decided-by %q: a home the owner has not confirmed is said `%s`", file, decidedBy, chair))
	}
	return v
}

func (t Tree) described() []string {
	var v []string
	for _, zonePath := range t.zonePaths() {
		zone := t.Zones[zonePath]
		if zone.Program {
			continue
		}
		if zone.Path != zonePath {
			v = append(v, fmt.Sprintf("%s/zone.yaml: declares the zone %q", zonePath, zone.Path))
		}
		status := "living"
		if zone.Status != "" {
			status = zone.Status
		}
		v = append(v, t.declared(zonePath+"/zone.yaml", status, zone.DecidedBy)...)
		v = append(v, t.readme(zonePath, zonePath, zone.Purpose, formOf(status, bordered))...)
	}
	for _, brickPath := range t.brickPaths() {
		brick := t.Bricks[brickPath]
		if t.Zones[brick.Zone].Program {
			file := brickPath + "/" + programFile
			if brick.Name != t.Product.Program {
				v = append(v, fmt.Sprintf("%s: declares the program %q, and the product names its program %q", file, brick.Name, t.Product.Program))
			}
			v = append(v, t.declared(file, brick.Status, "")...)
			if !slices.Contains(languages, brick.Language) {
				v = append(v, fmt.Sprintf("%s: language %q is not one of %v", file, brick.Language, languages))
			}
			v = append(v, t.readme(brickPath, brickPath, brick.Purpose, bordered)...)
			continue
		}
		if brick.Extension != nil {
			if brick.Name != path.Base(brickPath) {
				v = append(v, fmt.Sprintf("%s/extension.yaml: declares the extension %q: run `make skeleton-generate`", brickPath, brick.Name))
			}
			v = append(v, t.declared(brickPath+"/extension.yaml", brick.Status, "")...)
			v = append(v, t.readme(brickPath, path.Base(brickPath), brick.Purpose, formOf(brick.Status, bordered))...)
			continue
		}
		if brick.Name != path.Base(brickPath) {
			v = append(v, fmt.Sprintf("%s/brick.yaml: declares the brick %q", brickPath, brick.Name))
		}
		v = append(v, t.declared(brickPath+"/brick.yaml", brick.Status, brick.DecidedBy)...)
		if !slices.Contains(languages, brick.Language) {
			v = append(v, fmt.Sprintf("%s/brick.yaml: language %q is not one of %v", brickPath, brick.Language, languages))
		}
		if (brick.Zone == kernel) != slices.Contains(rings, brick.Ring) {
			v = append(v, fmt.Sprintf("%s/brick.yaml: a brick of the kernel, and only one, declares its ring, one of %v", brickPath, rings))
		}
		living := bordered
		if brick.Zone == kernel {
			living = bare
		}
		v = append(v, t.readme(brickPath, brick.Name, brick.Purpose, formOf(brick.Status, living))...)
	}
	for _, facePath := range t.hostPaths() {
		face := t.Faces[facePath]
		if face.Name != path.Base(facePath) {
			v = append(v, fmt.Sprintf("%s/face.yaml: declares the face %q", facePath, face.Name))
		}
		v = append(v, t.declared(facePath+"/face.yaml", face.Status, face.DecidedBy)...)
		if !slices.Contains(languages, face.Language) {
			v = append(v, fmt.Sprintf("%s/face.yaml: language %q is not one of %v", facePath, face.Language, languages))
		}
		v = append(v, t.readme(facePath, face.Name, face.Purpose, formOf(face.Status, bordered))...)
	}
	for _, unitPath := range t.unitPaths() {
		unit := t.Units[unitPath]
		if unit.Inline {
			v = append(v, t.declared("product.yaml: the unit "+unitPath, unit.Status, unit.DecidedBy)...)
			if _, err := fs.Stat(t.FS, unitPath); err != nil && unit.Status == "living" {
				v = append(v, fmt.Sprintf("product.yaml: the unit %s is declared living, and is no folder", unitPath))
			}
			continue
		}
		if unit.Name != path.Base(unitPath) {
			v = append(v, fmt.Sprintf("%s/unit.yaml: declares the unit %q", unitPath, unit.Name))
		}
		v = append(v, t.declared(unitPath+"/unit.yaml", unit.Status, unit.DecidedBy)...)
		v = append(v, t.readme(unitPath, unit.Name, unit.Purpose, formOf(unit.Status, bare))...)
	}
	for _, zonePath := range t.zonePaths() {
		for _, kind := range t.Zones[zonePath].Kinds {
			_, isBrick := t.Bricks[kind.Owner]
			if !isBrick {
				v = append(v, fmt.Sprintf("%s/zone.yaml: the kind %s is read by %q, which is no brick", zonePath, kind.Name, kind.Owner))
			}
			v = append(v, t.declared(zonePath+"/zone.yaml: the kind "+kind.Name, kind.Status, kind.DecidedBy)...)
			v = append(v, t.readme(zonePath+"/"+kind.Name, kind.Name, kind.Purpose, bare)...)
		}
	}
	for _, parent := range t.parents() {
		if raw, _ := fs.ReadFile(t.FS, parent+"/README.md"); !strings.HasPrefix(string(raw), "# "+parent+"\n\n") {
			v = append(v, parent+"/README.md: a folder of zones opens with its title and says what its zones are")
		}
	}
	if _, err := fs.Stat(t.FS, t.Product.Laws+"/README.md"); err != nil {
		v = append(v, "product.yaml: the laws live in "+t.Product.Laws+", which holds no README")
	}
	for _, part := range t.Product.Parts {
		if !slices.Contains([]string{"running", "being-made"}, part.State) || !slices.Contains([]string{"machine", "agent", "os"}, part.Space) {
			v = append(v, fmt.Sprintf("product.yaml: the part %s has state %q in space %q", part.Name, part.State, part.Space))
		}
		for _, home := range part.Home {
			_, isZone := t.Zones[home]
			if _, isBrick := t.Bricks[home]; !isZone && !isBrick {
				v = append(v, fmt.Sprintf("product.yaml: the part %s lives in %s, which is no zone and no brick", part.Name, home))
			}
		}
	}
	return v
}

// invariant: a README opens with its title and its purpose. A zone and a living unit then say what they own and
// what they never do; an outline says its contract in three lines: what it owns, what it imports, what imports it.
func (t Tree) readme(dir, title, purpose string, owes form) []string {
	var v []string
	if end := strings.TrimSuffix(purpose, "."); purpose == "" || end == purpose || strings.ContainsAny(end, "\n?!") || strings.Contains(end, ". ") {
		v = append(v, dir+": its purpose is not one sentence")
	}
	raw, _ := fs.ReadFile(t.FS, dir+"/README.md")
	opening := "# " + title + "\n\n" + purpose + "\n"
	rest, opens := strings.CutPrefix(string(raw), opening)
	switch {
	case !opens:
		v = append(v, dir+"/README.md: does not open with its title and its purpose, word for word")
	case owes == bordered && (!strings.Contains(rest, "\n## Owns\n\n- ") || !strings.Contains(rest, "\n## Never\n\n- ")):
		v = append(v, dir+"/README.md: does not say what it owns and what it never does, under `## Owns` and `## Never`")
	case owes == outlined && !contract.MatchString(rest):
		v = append(v, dir+"/README.md: an outline says its contract in three lines, under `## Contract`: `- Owns:`, `- Imports:`, `- Imported by:`")
	}
	return v
}

var contract = regexp.MustCompile(`^\n## Contract\n\n- Owns: [^\n]+\n- Imports: [^\n]+\n- Imported by: [^\n]+\n`)
