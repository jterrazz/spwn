package skeleton

import (
	"bytes"
	"fmt"
	"go/ast"
	"go/parser"
	"go/printer"
	"go/token"
	"io/fs"
	"slices"
	"strings"

	"spwn.sh/core/extension"
	"spwn.sh/core/kernel/schema"
	"spwn.sh/core/plugin"
)

// value: one proof that builds the program and runs it, where a rule reads the tree: its name in plain words, what
// it protects, the test that is it, and the test that proves it bites.
type Proof struct {
	Name     string
	Protects string
	Package  string
	Test     string
	Bites    string
}

var Proofs = []Proof{
	{"the core is whole with no extension", "what is core is what the program is with nothing added: it composes, shows its own tab and reads its own configuration", "./core/specs", "TestTheCoreComposesWithNoExtension", "TestWhatTheCoreCannotHoldIsRefusedAtComposition"},
	{"every extension can be deleted", "with the folder of an extension and its line gone, the program builds, the proofs of the core pass, and no file written by hand in the core, the primitives, ui or the faces changed", "./app/specs", "TestEveryExtensionCanBeDeleted", "TestTheDeletionTestRefusesACoreThatNamesAnExtension"},
	{"the effect of every plugin can be deleted", "with the folder of a plugin that holds an effect and its line of the store gone, the program builds, the proofs of the core and of the store pass, and no file written by hand in the core, the primitives, ui or the faces changed", "./app/specs", "TestEveryEffectOfAPluginCanBeDeleted", "TestTheDeletionTestRefusesACoreThatNamesAnEffect"},
	{"every concept of the API is used by a living extension", "the API holds nothing no feature needed: a concept the specimen alone gives fails", "./specs/architecture/skeleton", "TestEveryConceptOfTheAPIIsUsedByALivingExtension", "TestAConceptNoLivingExtensionUsesIsSeen"},
	{"every contribution point of the manifest is used by a plugin of the store", "the manifest holds no key no plugin needed: a key the store never writes fails", "./specs/architecture/skeleton", "TestEveryContributionPointIsUsedByAPluginOfTheStore", "TestAContributionPointNoPluginUsesIsSeen"},
	{"the wire of the core is the same with and without extensions", "an extension adds calls of its own and changes no document of the core, byte for byte", "./app/specs", "TestTheWireOfTheCoreIsTheSameWithAndWithoutExtensions", "TestTheWireProofSeesACallAddedToTheCore"},
	{"a reach that is not granted is refused", "an extension reaches a machine as far as its grants and no further, at composition for what it declares and at use for what it does", "./core/specs", "TestAReachThatIsNotGrantedIsRefused", "TestWhatTheCoreCannotHoldIsRefusedAtComposition"},
	{"the configuration is read once, and a secret never crosses", "each unit is handed its own section, a wrong value refuses the program in a sentence that names the key, and a secret is in no stream", "./core/specs", "TestTheConfigurationCrossesThroughTheContractAndASecretNeverDoes", "TestAWrongConfigurationRefusesTheProgram"},
	{"a page of blocks is read through its call, and the tree names it", "what a face draws is answered by the engine and by nothing else: the tree is built from the pages the parts gave, a page is read by the name its entry opens, through the call of its part and its presenter, and a document its pattern does not hold reaches no face", "./core/specs", "TestAPageOfBlocksIsReadThroughItsCallAndTheTreeNamesIt", "TestAPageItsPatternDoesNotHoldReachesNoFace"},
	{"the surface of each API is committed", "what an extension can import, and what a plugin can declare and import, change only with the `API` of each raised, in a diff a reader sees", "./specs/architecture/skeleton", "TestWhatIsGeneratedIsFresh", "TestASurfaceThatChangesWithoutARaisedAPIIsRefused"},
	{"what is derived from a description agrees with it", "the JSON Schema generated from a document is held against a judge that knows nothing of the reading: on every case and every manifest of the store, both accept or both refuse its structure", "./specs/architecture/skeleton", "TestTheGeneratedSchemaAgreesWithTheReading", "TestTheIndependentJudgeSeesADerivationThatLies"},
	{"one story crosses the program", "the built binary, with its real adapters, does what the units promise together", "./app/specs", "TestOneStoryAcrossTheProgram", "TestOneStoryAcrossTheProgram"},
}

// value: the exported surface of the API: every exported declaration of its package, without its body and without a
// comment, one after the other in the order of their text.
func Surface(fsys fs.FS, api string) (string, error) {
	entries, err := fs.ReadDir(fsys, api)
	if err != nil {
		return "", err
	}
	var declared []string
	for _, entry := range entries {
		name := api + "/" + entry.Name()
		if entry.IsDir() || !isGo(name) || strings.HasSuffix(name, "_test.go") {
			continue
		}
		raw, err := fs.ReadFile(fsys, name)
		if err != nil {
			return "", err
		}
		files := token.NewFileSet()
		parsed, err := parser.ParseFile(files, name, raw, parser.SkipObjectResolution)
		if err != nil {
			return "", err
		}
		for _, declaration := range parsed.Decls {
			switch declaration := declaration.(type) {
			case *ast.FuncDecl:
				if !declaration.Name.IsExported() || declaration.Recv != nil {
					continue
				}
				declaration.Body, declaration.Doc = nil, nil
			case *ast.GenDecl:
				if declaration.Tok == token.IMPORT {
					continue
				}
				declaration.Doc = nil
			}
			var printed bytes.Buffer
			if err := printer.Fprint(&printed, files, declaration); err != nil {
				return "", err
			}
			declared = append(declared, printed.String()+"\n")
		}
	}
	slices.Sort(declared)
	return strings.Join(declared, "\n"), nil
}

// value: the committed report of the surface: the number of the API, then the surface.
func Report(surface string, number int) string {
	return fmt.Sprintf("api: %d\n\n%s", number, surface)
}

// invariant: a surface that differs from the committed report is accepted only with a number above the committed
// one; the first report is accepted as it is.
func Raised(api, committed, surface string, number int) error {
	if committed == "" || committed == Report(surface, number) {
		return nil
	}
	var was int
	if _, err := fmt.Sscanf(committed, "api: %d\n", &was); err != nil {
		return fmt.Errorf("%s/api.txt does not open with its number", api)
	}
	if number <= was {
		return fmt.Errorf("the exported surface of %s changed and `API` is still %d: raise it there, then run `make skeleton-generate`", api, number)
	}
	return nil
}

// value: one API of the core, as it is committed and read: its folder, the number it carries, and the page of the
// manual generated from its code, which opens on the one type everything of it hangs from.
type Exposed struct {
	Folder string
	Number int
	Page   string
	Title  string
	Opens  string
	Root   string
	// value: the document the API describes, when it is one: the page lists its keys from its description, and no
	// struct of the folder is listed beside them.
	Document schema.Described
}

// value: the two APIs: what an extension is written against, and what a plugin is.
var APIs = []Exposed{
	{api, extension.API, "docs/reference/extension-api.md", "The API of extensions", "Everything an extension can give the program is a field of one value, `extension.Extension`, and everything it can use is on this page: an extension imports `" + Module + "/" + api + "`, the standard library and itself, and a rule refuses anything else.", "Extension", nil},
	{pluginAPI, plugin.API, "docs/reference/plugin-manifest.md", "The manifest of a plugin", "Everything a plugin can hold and declare is a key of one document, its `entry.yaml`, described once by `plugin.Document`: a key that is not on this page is refused, with its line, its column and the nearest key. The same description gives `" + pluginAPI + "/manifest.schema.json`, which an editor completes a manifest with. The code of a plugin is one effect, and imports `" + Module + "/" + pluginAPI + "` and the standard library: a rule refuses anything else.", "The manifest", plugin.Document},
}
