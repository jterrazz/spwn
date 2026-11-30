package skeleton

import (
	"fmt"
	"go/ast"
	"go/parser"
	"go/token"
	"io/fs"
	"path"
	"regexp"
	"slices"
	"strconv"
	"strings"
)

// value: a failure a call declares, read from the code that declares it: its code, the sentence a person reads, the
// status its command exits with, and the list of stories of the unit that owns it.
type failing struct {
	code, unit, list, sentence, repair string
	exit                               int
}

// value: a finding a check answers, read from the code that forms it: its sentence with a gap for each thing
// computed, and what a printed line matches when it is that sentence.
type noticed struct {
	unit, list, sentence string
	printed              *regexp.Regexp
}

type declaredSentences struct {
	failures []failing
	findings []noticed
	wrong    []string
}

// value: how a thing computed reads in a sentence; the statuses the four types of the kernel exit with; a verb of a
// written format; and what a code is.
const gap = "…"

var (
	failureExits = map[string]int{"Refused": 2, "NotFound": 2, "NeedsConfirmation": 2, "Failed": 1}
	formatVerb   = regexp.MustCompile(`%[-+# 0-9.]*[a-zA-Z]`)
	failureShape = regexp.MustCompile(`^[a-z0-9-]+(?:\.[a-z0-9-]+)+$`)
)

func typeName(expr ast.Expr) string {
	switch e := expr.(type) {
	case *ast.Ident:
		return e.Name
	case *ast.SelectorExpr:
		return e.Sel.Name
	case *ast.StarExpr:
		return typeName(e.X)
	}
	return ""
}

func elementName(expr ast.Expr) string {
	switch e := expr.(type) {
	case *ast.ArrayType:
		return typeName(e.Elt)
	case *ast.MapType:
		return typeName(e.Value)
	}
	return ""
}

func writtenText(expr ast.Expr) (string, bool) {
	lit, is := expr.(*ast.BasicLit)
	if !is || lit.Kind != token.STRING {
		return "", false
	}
	value, err := strconv.Unquote(lit.Value)
	return value, err == nil
}

// value: the parts of a sentence as code forms it, in their order: each text written, and a gap for each thing
// computed. A text, texts joined and one `fmt.Sprintf` of a written format are read; anything else is one gap.
func phrase(expr ast.Expr) []string {
	switch e := expr.(type) {
	case *ast.BasicLit:
		if said, is := writtenText(e); is {
			return []string{said}
		}
	case *ast.ParenExpr:
		return phrase(e.X)
	case *ast.BinaryExpr:
		if e.Op == token.ADD {
			return append(phrase(e.X), phrase(e.Y)...)
		}
	case *ast.CallExpr:
		if typeName(e.Fun) != "Sprintf" || len(e.Args) == 0 {
			break
		}
		format, is := writtenText(e.Args[0])
		if !is {
			break
		}
		var parts []string
		rest := strings.ReplaceAll(format, "%%", "\x00")
		for at := formatVerb.FindStringIndex(rest); at != nil; at = formatVerb.FindStringIndex(rest) {
			parts = append(parts, strings.ReplaceAll(rest[:at[0]], "\x00", "%"), gap)
			rest = rest[at[1]:]
		}
		return append(parts, strings.ReplaceAll(rest, "\x00", "%"))
	}
	return []string{gap}
}

// value: the sentence the parts make, what a printed line matches when it is that sentence, and whether any word of
// it is written.
func formed(parts []string) (string, *regexp.Regexp, bool) {
	var sentence, pattern strings.Builder
	isWorded, afterGap := false, false
	for _, part := range parts {
		switch {
		case part == "":
		case part == gap:
			if !afterGap {
				sentence.WriteString(gap)
				pattern.WriteString(".+")
			}
			afterGap = true
		default:
			sentence.WriteString(part)
			pattern.WriteString(regexp.QuoteMeta(part))
			isWorded, afterGap = true, false
		}
	}
	return sentence.String(), regexp.MustCompile(pattern.String()), isWorded
}

// invariant: a sentence of the engine has one owner, the unit whose code declares it: a brick of the core answers
// for it on the list of the program, a living extension on its own. It is read from the code as it is parsed, never
// from how a line happens to be laid out, so a failure written in any form is seen or refused.
func (t Tree) declaredSentences() declaredSentences {
	var all declaredSentences
	declaredIn := map[string]string{}
	seen := map[string]bool{}
	own := path.Join(t.face(), storiesFolder, pendingStories)
	for _, file := range t.zoneFiles(isGo) {
		if t.proof(file) {
			continue
		}
		unit, list, specimen := t.brickOf(file), own, false
		if brick := t.Bricks[unit]; brick.Extension != nil {
			specimen = path.Base(unit) == t.Zones[brick.Zone].Specimen
			list = path.Join(unit, storiesFolder, pendingStories)
		}
		if unit == "" {
			unit = path.Dir(file)
		}
		raw, _ := fs.ReadFile(t.FS, file)
		parsed, err := parser.ParseFile(token.NewFileSet(), file, raw, parser.SkipObjectResolution)
		if err != nil {
			continue
		}
		failure := func(lit *ast.CompositeLit) {
			fields := map[string]ast.Expr{}
			for _, elt := range lit.Elts {
				pair, keyed := elt.(*ast.KeyValueExpr)
				if !keyed {
					all.wrong = append(all.wrong, fmt.Sprintf("%s: declares a failure by position: its code, its type, its sentence and its repair are each written under their name", file))
					return
				}
				fields[typeName(pair.Key)] = pair.Value
			}
			if len(fields) == 0 {
				return
			}
			code, isCoded := writtenText(fields["Code"])
			when, isWorded := writtenText(fields["When"])
			repair, isRepaired := writtenText(fields["Repair"])
			exit, isTyped := failureExits[typeName(fields["Type"])]
			switch other := declaredIn[code]; {
			case !isCoded || !failureShape.MatchString(code):
				all.wrong = append(all.wrong, fmt.Sprintf("%s: declares a failure whose code is not written in it: a code is one text, `<noun>.<what-failed>`", file))
				return
			case other != "" && !specimen:
				all.wrong = append(all.wrong, fmt.Sprintf("%s: declares the failure %s, which %s declares already: a sentence has one owner", file, code, other))
				return
			case !isTyped:
				all.wrong = append(all.wrong, fmt.Sprintf("%s: the failure %s does not say its type, one of the four of the kernel: the status its command exits with is computed from it", file, code))
			case !isWorded || strings.TrimSpace(when) == "":
				all.wrong = append(all.wrong, fmt.Sprintf("%s: the failure %s does not hold its sentence: `When` is one text, word for word what a person reads", file, code))
			case !isRepaired || strings.TrimSpace(repair) == "":
				all.wrong = append(all.wrong, fmt.Sprintf("%s: the failure %s does not hold its repair: `Repair` is one text, what a person does next", file, code))
			}
			if specimen {
				return
			}
			declaredIn[code] = file
			all.failures = append(all.failures, failing{code, unit, list, when, repair, exit})
		}
		finding := func(lit *ast.CompositeLit) {
			for _, elt := range lit.Elts {
				pair, keyed := elt.(*ast.KeyValueExpr)
				if !keyed {
					all.wrong = append(all.wrong, fmt.Sprintf("%s: declares a finding by position: its sentence is written under `Says`", file))
					return
				}
				if typeName(pair.Key) != "Says" {
					continue
				}
				if _, relayed := pair.Value.(*ast.SelectorExpr); relayed {
					return
				}
				sentence, printed, isWorded := formed(phrase(pair.Value))
				if !isWorded {
					all.wrong = append(all.wrong, fmt.Sprintf("%s: forms the sentence of a finding elsewhere: `Says` is written where the finding is, as a text, texts joined or one `fmt.Sprintf` of a written format, so that it is read where it is declared", file))
					return
				}
				if !specimen && !seen[list+"\n"+sentence] {
					seen[list+"\n"+sentence] = true
					all.findings = append(all.findings, noticed{unit, list, sentence, printed})
				}
			}
		}
		ast.Inspect(parsed, func(node ast.Node) bool {
			switch n := node.(type) {
			case *ast.FuncDecl:
				if n.Type.Results == nil {
					break
				}
				for _, result := range n.Type.Results.List {
					if typeName(result.Type) == "Mode" {
						all.wrong = append(all.wrong, fmt.Sprintf("%s: %s answers a failure: a failure is one literal of a contract, with its code, its type, its sentence and its repair written in it, and no function builds one", file, n.Name.Name))
					}
				}
			case *ast.CompositeLit:
				switch of := elementName(n.Type); {
				case typeName(n.Type) == "Mode":
					failure(n)
				case typeName(n.Type) == "Finding":
					finding(n)
				case of == "Mode" || of == "Finding":
					for _, elt := range n.Elts {
						if pair, keyed := elt.(*ast.KeyValueExpr); keyed {
							elt = pair.Value
						}
						inner, is := elt.(*ast.CompositeLit)
						switch {
						case !is || inner.Type != nil:
						case of == "Mode":
							failure(inner)
						default:
							finding(inner)
						}
					}
				}
			}
			return true
		})
	}
	slices.SortFunc(all.failures, func(a, b failing) int { return strings.Compare(a.code, b.code) })
	return all
}

// invariant: a failure and a finding are written where they are declared. A failure is one literal with its code,
// its type, its sentence and its repair under their names, each a text, and no function builds one; the sentence of
// a finding is written where the finding is. So every sentence the engine says is read from its declaration, and a
// story can be held to the words.
func (t Tree) readable() []string {
	return t.declaredSentences().wrong
}
