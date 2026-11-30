package skeleton

import (
	"fmt"
	"io/fs"
	"path"
	"slices"
	"strings"
)

var ruleD05 = Rule{ID: "D-05", Name: "a face holds no rule", Protects: "the program has three faces, and each is thin: the desktop app holds a display, ui and the asking, and no `domain/`, since every rule is the core's; its application knows neither its shell nor what draws, which `infrastructure/` and the composition import", Check: Tree.faces}

var // value: the faces of the one program; the window, the Guide and the menu bar are parts of the desktop.
programFaces = []string{"cli", "engine", "desktop"}

// value: the folders that hold a display: the TypeScript of the desktop app of a program.
func (t Tree) faceFolders() []string {
	var faces []string
	for _, brickPath := range t.brickPaths() {
		if _, err := fs.Stat(t.FS, brickPath+"/desktop/src"); err == nil {
			faces = append(faces, brickPath+"/desktop/src")
		}
	}
	return faces
}

func (t Tree) faces() []string {
	var v []string
	for _, facePath := range t.hostPaths() {
		if !slices.Contains(programFaces, path.Base(facePath)) {
			v = append(v, fmt.Sprintf("%s: a program has three faces, %s: the window, the Guide and the menu bar are parts of the desktop", facePath, strings.Join(programFaces, ", ")))
		}
		for _, file := range t.files(facePath, func(string) bool { return true }) {
			if slices.Contains(strings.Split(path.Dir(file), "/"), "domain") {
				v = append(v, fmt.Sprintf("%s: a face holds no rule, so it holds no `domain/`: every rule is the core's", file))
			}
		}
	}
	for _, face := range t.faceFolders() {
		for _, file := range t.files(face, isScript) {
			for _, spec := range t.scriptImports(file) {
				inside := strings.TrimPrefix(spec, t.brickOf(spec)+"/")
				within := strings.TrimPrefix(file, face+"/")
				whole := !strings.Contains(within, "/") || strings.HasPrefix(within, "composition/")
				inbound := strings.HasPrefix(within, "infrastructure/inbound/")
				outbound := strings.HasPrefix(within, "infrastructure/outbound/")
				crosses := bridgeOf(file) != "" && strings.HasPrefix(spec, Legacy+"/")
				switch {
				case proves(file, spec), crosses:
				case of(shellAPI, spec) && !whole && !inbound && !outbound:
					v = append(v, fmt.Sprintf("%s: imports %s: the API of the shell is imported by `infrastructure/` and the composition alone; the application of a face knows no shell", file, spec))
				case of(renderer, spec) && !whole && !inbound:
					v = append(v, fmt.Sprintf("%s: imports %s: a page is drawn in `infrastructure/inbound` alone; the application of a face draws nothing, and what reaches out draws nothing", file, spec))
				case of(shellAPI, spec), of(renderer, spec):
				case !strings.HasPrefix(spec, face+"/") && !strings.HasPrefix(inside, "display/") && !strings.HasPrefix(spec, "node:") && t.zoneOf(spec) != "ui" && spec != scriptAPI:
					v = append(v, fmt.Sprintf("%s: imports %s: a face holds no rule; it imports a display, the API, ui, its own files, and what the runtime gives it to ask with", file, spec))
				}
			}
		}
	}
	return v
}

var renderer = []string{"react", "react-dom"}

var shellAPI = []string{"@tauri-apps"}
