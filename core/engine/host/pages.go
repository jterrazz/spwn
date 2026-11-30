package host

import (
	"context"
	"encoding/json"
	"fmt"

	"spwn.sh/core/extension"
)

// value: what reads a page of blocks for a machine; nil for a page whose body is code, which has no document.
// invariant: a page is read as any caller reads its part: the call the page names is asked through the handle of the
// part, its answer is written as the wire writes it, and the presenter is handed those bytes and nothing else. A
// document that is not sound, or that the pattern of the page does not hold, is refused here and reaches no face.
func Reads(e extension.Extension, shown extension.Page, open Open) func(ctx context.Context, machine string) (extension.Document, error) {
	if shown.Blocks == nil {
		return nil
	}
	return func(ctx context.Context, machine string) (extension.Document, error) {
		for _, handler := range Calls(e, open, nil) {
			if handler.Meta().Name != shown.Answers {
				continue
			}
			asked, err := json.Marshal(map[string]string{"machine": machine})
			if err != nil {
				return extension.Document{}, err
			}
			answer, err := handler.Invoke(ctx, asked, nil)
			if err != nil {
				return extension.Document{}, err
			}
			written, err := json.Marshal(answer)
			if err != nil {
				return extension.Document{}, err
			}
			document, err := shown.Blocks(written)
			if err != nil {
				return extension.Document{}, fmt.Errorf("the presenter of the page %s: %w", shown.ID, err)
			}
			if err := document.Sound(); err != nil {
				return extension.Document{}, fmt.Errorf("the page %s: %w", shown.ID, err)
			}
			if err := document.Fits(shown.Pattern); err != nil {
				return extension.Document{}, fmt.Errorf("the page %s: %w", shown.ID, err)
			}
			return document, nil
		}
		return extension.Document{}, fmt.Errorf("the page %s is answered by %s, which no call of %s is", shown.ID, shown.Answers, e.Name)
	}
}
