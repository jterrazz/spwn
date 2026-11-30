package plugin

import (
	"github.com/golangci/plugin-module-register/register"
	"golang.org/x/tools/go/analysis"
	"spwn.sh/primitives/quality"
	"spwn.sh/specs/architecture/skeleton/analyzers"
)

func init() {
	register.Plugin("spwn", New)
}

// value: what the linter is handed in `.golangci.yml`: the baseline of the debts the rules still owe, as a path from
// the root of the repository.
type settings struct {
	Baseline string `json:"baseline"`
}

type linter struct {
	debts quality.Debts
}

func New(raw any) (register.LinterPlugin, error) {
	given, err := register.DecodeSettings[settings](raw)
	if err != nil {
		return nil, err
	}
	debts, err := baseline(given.Baseline)
	if err != nil {
		return nil, err
	}
	return linter{debts: debts}, nil
}

func (l linter) GetLoadMode() string { return register.LoadModeTypesInfo }

// invariant: the editor says what the gate says: a finding the baseline holds is not shown, and a file that crosses a
// rule more than its line says shows every finding of it. A debt that is paid is the gate's to refuse, which sees the
// whole tree.
func (l linter) BuildAnalyzers() ([]*analysis.Analyzer, error) {
	built := make([]*analysis.Analyzer, 0, len(analyzers.All))
	for _, original := range analyzers.All {
		held := *original
		held.Run = func(pass *analysis.Pass) (any, error) {
			var said []analysis.Diagnostic
			judged := *pass
			judged.Report = func(d analysis.Diagnostic) { said = append(said, d) }
			result, err := original.Run(&judged)
			crossings := map[string]int{}
			for _, d := range said {
				crossings[pass.Fset.Position(d.Pos).Filename]++
			}
			for _, d := range said {
				file := pass.Fset.Position(d.Pos).Filename
				if !l.debts.Holds(analyzers.ID(original), relative(file), crossings[file]) {
					pass.Report(d)
				}
			}
			return result, err
		}
		built = append(built, &held)
	}
	return built, nil
}
