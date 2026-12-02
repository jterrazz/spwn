package skeleton

import (
	"fmt"
	"io/fs"
	"path"
	"slices"
	"strings"
)

var ruleP01 = Rule{ID: "P-01", Name: "a page is blocks or code", Protects: "a page says who draws its body, and no unit says a tab: blocks by default, folded by a presenter in Go that is handed an answer and nothing else, or the code of one named file of `display/`; a body no page names, a presenter beside no page of blocks and TypeScript anywhere else in an extension are refused, so an extension that codes no page holds no TypeScript", Check: Tree.paged}

// value: the six patterns a page is laid out in; the folder a presenter is written in, and the one a coded body is.
var pagePatterns = []string{"dashboard", "table", "object", "gallery", "document", "settings"}

const bodies = "display"

// invariant: a page is blocks or code, never both and never a tab. A unit says neither `tabs` nor `glances`; a page a
// living extension gives says one of the six patterns, a call the extension gives, and who draws its body: blocks, by
// a presenter in Go under `page/`, or code, by the file of `display/` it names. A body no page names, a `display/`
// beside no coded page, a presenter beside no page of blocks, and TypeScript anywhere else in an extension are
// refused; a presenter is handed an answer and imports the API and the contract of its own unit alone.
func (t Tree) paged() []string {
	var v []string
	for _, brickPath := range t.brickPaths() {
		brick := t.Bricks[brickPath]
		declaration := brickPath + "/" + brick.Declaration()
		codes := brick.Publishes.Pages
		blocks := false
		retired := len(brick.Publishes.Tabs) + len(brick.Publishes.Glances)
		if m := brick.Extension; m != nil {
			retired += len(m.Tabs) + len(m.Glances)
			codes = nil
			declaration = brickPath + "/extension.yaml"
			seen := map[string]bool{}
			for _, shown := range m.Pages {
				if m.Status != "living" {
					continue
				}
				switch {
				case seen[shown.ID]:
					v = append(v, fmt.Sprintf("%s: gives the page %s twice", declaration, shown.ID))
				case !slices.Contains(pagePatterns, shown.Pattern):
					v = append(v, fmt.Sprintf("%s: the page %s is laid out in %q, which is none of %v", declaration, shown.ID, shown.Pattern, pagePatterns))
				case !slices.Contains(m.Calls, shown.Call):
					v = append(v, fmt.Sprintf("%s: the page %s is answered by %q, which is no call the extension gives", declaration, shown.ID, shown.Call))
				case shown.Blocks && shown.Code != "":
					v = append(v, fmt.Sprintf("%s: the page %s is blocks and code together: its body has one author", declaration, shown.ID))
				case !shown.Blocks && shown.Code == "":
					v = append(v, fmt.Sprintf("%s: the page %s is neither blocks nor code: nothing draws its body", declaration, shown.ID))
				case shown.Code != "" && !t.holds(path.Join(brickPath, bodies, shown.Code+".ts")):
					v = append(v, fmt.Sprintf("%s: the page %s is drawn by the code %s, and %s/%s.ts is not there", declaration, shown.ID, shown.Code, bodies, shown.Code))
				}
				seen[shown.ID] = true
				blocks = blocks || shown.Blocks
				if shown.Code != "" {
					codes = append(codes, shown.Code)
				}
			}
		}
		if retired > 0 {
			v = append(v, fmt.Sprintf("%s: says `tabs` or `glances`: a page replaced both, and says who draws its body", declaration))
		}
		for _, file := range t.files(path.Join(brickPath, bodies), isScript) {
			name := strings.TrimSuffix(path.Base(file), path.Ext(file))
			if generated(file) || strings.Contains(file, ".test.") || slices.Contains(codes, name) {
				continue
			}
			v = append(v, fmt.Sprintf("%s: a body no page of its unit names: a coded page is declared, and a page of blocks holds no TypeScript", file))
		}
		if brick.Extension == nil {
			continue
		}
		for _, file := range t.files(brickPath, isScript) {
			if !strings.HasPrefix(file, path.Join(brickPath, bodies)+"/") {
				v = append(v, fmt.Sprintf("%s: the TypeScript of an extension lives in `%s/` alone, as the body of a coded page", file, bodies))
			}
		}
		for _, file := range t.files(path.Join(brickPath, presenters), isGo) {
			if t.proof(file) {
				continue
			}
			if !blocks {
				v = append(v, fmt.Sprintf("%s: a presenter, and no page of its extension is blocks", file))
			}
			for _, imported := range t.imports(file) {
				inside, isLocal := local(imported)
				if isLocal && inside != api && inside != path.Join(brickPath, "contract") {
					v = append(v, fmt.Sprintf("%s: imports %s: a presenter is handed an answer and folds it into a document; it imports the API (%s) and the contract of its own unit", file, inside, api))
				}
			}
		}
	}
	return v
}

// value: whether a file is there.
func (t Tree) holds(file string) bool {
	_, err := fs.Stat(t.FS, file)
	return err == nil
}
