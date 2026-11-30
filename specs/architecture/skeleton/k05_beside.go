package skeleton

import (
	"fmt"
	"io/fs"
	"regexp"
	"strings"
)

var ruleK05 = Rule{ID: "K-05", Name: "the program keeps its files under one leaf", Protects: "this tree runs beside the release it replaces and shares no path with it: the product names one folder name, which is not the name of the program, one brick writes it, and no code names another folder of the roots the system gives", Check: Tree.beside}

var rootedPath = regexp.MustCompile(`(?:\.config|\.local/share|\.local/state|\.cache|Library/Application Support|Library/Caches|Library/Preferences|Library/Logs)/([A-Za-z0-9_.-]+)`)

var rootAsked = regexp.MustCompile(`os\.User(?:Config|Home|Cache)Dir|"XDG_[A-Z_]+"|Getenv\("HOME"\)|Join\([^)\n]*"(?:\.config|\.local|\.cache|Library)"`)

const systemsOwn = "com.apple."

const leafOwner = kernel + "/configuration"

// invariant: the program keeps its files under one leaf. The product names it once, it is not the name of the
// program, under which the release it replaces keeps its own, and no code names another folder of the roots the
// system gives; the leaf itself is written by the one brick that reads how the program runs.
func (t Tree) beside() []string {
	var v []string
	leaf := t.Product.Leaf
	switch {
	case !inputName.MatchString(leaf):
		v = append(v, "product.yaml: names no leaf: the one folder name the program keeps its files under, in lowercase letters, digits and dashes")
	case leaf == t.Product.Program:
		v = append(v, fmt.Sprintf("product.yaml: the leaf is `%s`, the name of the program: the release this tree replaces keeps its files under that name, and the two share no path", leaf))
	}
	for _, file := range t.zoneFiles(isGo) {
		if t.proof(file) || len(t.Zones[t.zoneOf(file)].Kinds) > 0 {
			continue
		}
		raw, _ := fs.ReadFile(t.FS, file)
		for _, rooted := range rootedPath.FindAllStringSubmatch(string(raw), -1) {
			if rooted[1] != leaf && !strings.HasPrefix(rooted[1], systemsOwn) {
				v = append(v, fmt.Sprintf("%s: names the folder %s: the program keeps its files under the one leaf `%s`, and under nothing else of the roots the system gives it", file, rooted[0], leaf))
			}
		}
		if asked := rootAsked.FindString(string(raw)); asked != "" && !strings.HasPrefix(file, leafOwner+"/") {
			v = append(v, fmt.Sprintf("%s: says %s: where the program keeps its files is asked once, by %s, and every path is handed down from it", file, asked, leafOwner))
		}
		if leaf != "" && strings.Contains(string(raw), `"`+leaf) && !strings.HasPrefix(file, leafOwner+"/") {
			v = append(v, fmt.Sprintf("%s: writes the leaf `%s`: one constant of %s says it, and every path is built from that", file, leaf, leafOwner))
		}
	}
	return v
}
