package schema_test

import (
	"encoding/json"
	"strings"
	"testing"

	"spwn.sh/core/kernel/schema"
)

type way interface{ way() }

type (
	boiled  struct{}
	fried   struct{}
	strayed struct{}
	blank   struct{}
)

func (boiled) way()  {}
func (fried) way()   {}
func (strayed) way() {}
func (blank) way()   {}

func (blank) MarshalJSON() ([]byte, error) { return json.Marshal(map[string]string{"way": ""}) }

func (boiled) MarshalJSON() ([]byte, error) { return json.Marshal(map[string]string{"way": "boil"}) }
func (fried) MarshalJSON() ([]byte, error)  { return json.Marshal(map[string]string{"way": "boil"}) }

// invariant: a variant's word is the one its own JSON writes under the key of its list; a variant that writes none,
// or the word of another, is refused when the list is declared.
func TestAVariantIsTheWordItWrites(t *testing.T) {
	list := schema.VariantsOf[way]("way", boiled{})
	if len(list.Variants) != 1 || list.Variants[0].Word != "boil" || list.Type.Name() != "way" {
		t.Errorf("got %+v", list)
	}
	for does, variants := range map[string][]way{"no word": {strayed{}}, "an empty word": {blank{}}, "a word twice": {boiled{}, fried{}}} {
		func() {
			defer func() {
				if said, _ := recover().(string); !strings.Contains(said, "schema: ") {
					t.Errorf("%s: declared, or refused with %q", does, said)
				}
			}()
			schema.VariantsOf[way]("way", variants...)
		}()
	}
}
