package skeleton

import (
	"fmt"
	"io/fs"
	"path"
	"slices"
	"strings"
)

var ruleV01 = Rule{ID: "V-01", Name: "a brick holds only the names of the anatomy", Protects: "every brick reads the same way, in Go and in TypeScript", Check: Tree.anatomy}

var // value: the names a brick's folder may hold, and nothing else.
facets = []string{"README.md", "brick.yaml", "contract", "internal", "composition.go", "specs", "skill", "page", "display", "package"}

var // value: the names the folder of an extension may hold: the same anatomy, declared by its one value.
extensionFacets = []string{"README.md", "extension.yaml", "extension.go", "contract", "internal", "specs", "skill", "page", "display", "store"}

var // value: the names the folder of the program may hold, beside its faces.
programFacets = []string{"README.md", programFile, programsList, "program.go", "specs"}

var // value: the three files that make a folder a member of the port's workspace, and the three folders they may make one.
workspaceFiles, workspaceMembers = []string{"package.json", "studio.config.ts", "tsconfig.json"}, []string{"core", "extensions", "primitives"}

// invariant: the port to TypeScript puts its workspace at the roots of `core`, `extensions` and `primitives`
// (specs/port/divergences.md), so each of those three holds the three files of a member, and no other folder does.
func ofTheWorkspace(folder, name string) bool {
	return slices.Contains(workspaceMembers, folder) && slices.Contains(workspaceFiles, name)
}

// invariant: this rule judges the Go that is leaving, and the port puts its TypeScript in the same folders
// (specs/port/divergences.md): a `.ts` or `.tsx` file is not its to judge, nor is a folder that holds TypeScript and no
// Go file at any depth. Whatever holds Go, a folder that holds no TypeScript, and every other file are judged.
func (t Tree) ofThePort(dir string, entry fs.DirEntry) bool {
	if !entry.IsDir() {
		return isTypeScript(entry.Name())
	}
	typed, held := false, false
	_ = fs.WalkDir(t.FS, dir+"/"+entry.Name(), func(name string, within fs.DirEntry, err error) error {
		if err == nil && !within.IsDir() {
			typed, held = typed || isTypeScript(name), held || isGo(name)
		}
		return nil
	})
	return typed && !held
}

func isTypeScript(name string) bool {
	return strings.HasSuffix(name, ".ts") || strings.HasSuffix(name, ".tsx")
}

// value: the entries of a brick's folder this rule judges: every one but the port's. A zone's root and the folders
// among zones are judged whole: the port's TypeScript lives in a brick, or is one of the three files of a workspace.
func (t Tree) anatomyOf(dir string) []fs.DirEntry {
	return slices.DeleteFunc(t.entries(dir), func(entry fs.DirEntry) bool { return t.ofThePort(dir, entry) })
}

func (t Tree) anatomy() []string {
	var v []string
	for _, zonePath := range t.zonePaths() {
		zone := t.Zones[zonePath]
		if zone.Program {
			continue
		}
		for _, entry := range t.entries(zonePath) {
			name := entry.Name()
			_, isBrick := t.Bricks[zonePath+"/"+name]
			ofTheAPI := zone.API && !entry.IsDir() && (isGo(name) || name == "api.txt" || strings.HasSuffix(name, ".schema.json"))
			ofTheSource := zone.Effects != nil && name == storesList
			if !isBrick && !ofTheAPI && !ofTheSource && name != "README.md" && name != "zone.yaml" && !slices.Contains(zone.Holds, name) && !zone.kind(name) && !ofTheWorkspace(zonePath, name) {
				v = append(v, fmt.Sprintf("%s/%s: neither a brick nor a name its zone declares", zonePath, name))
			}
		}
	}
	for _, parent := range t.parents() {
		for _, entry := range t.entries(parent) {
			composed := parent == path.Dir(coreFile) && (parent+"/"+entry.Name() == coreFile || entry.Name() == marker)
			if _, isZone := t.Zones[parent+"/"+entry.Name()]; !isZone && entry.Name() != "README.md" && !composed && !ofTheWorkspace(parent, entry.Name()) {
				v = append(v, fmt.Sprintf("%s/%s: sits among zones and is not one", parent, entry.Name()))
			}
		}
	}
	for _, brickPath := range t.brickPaths() {
		brick := t.Bricks[brickPath]
		for _, entry := range t.anatomyOf(brickPath) {
			name := entry.Name()
			known := slices.Contains(facets, name)
			switch {
			case brick.Extension != nil:
				known = slices.Contains(extensionFacets, name)
			case brick.Zone == kernel:
				known = name == "README.md" || name == "brick.yaml" || !entry.IsDir() && isGo(name)
			case t.Zones[brick.Zone].Program:
				known = slices.Contains(programFacets, name) || slices.Contains(brick.Faces, name)
			}
			if !known {
				v = append(v, fmt.Sprintf("%s/%s: not a name of the anatomy", brickPath, name))
			}
		}
		for _, entry := range t.anatomyOf(brickPath + "/internal") {
			if !slices.Contains(layers, "internal/"+entry.Name()) {
				v = append(v, fmt.Sprintf("%s/internal/%s: not a layer", brickPath, entry.Name()))
			}
		}
	}
	return v
}
