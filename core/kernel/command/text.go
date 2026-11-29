package command

import (
	"fmt"
	"reflect"
	"strings"
)

// value: a call's answer as a terminal reads it, until a page vocabulary
// replaces it: one `name: value` line per field, and one line per item of a
// list, its values in the order the document declares them.
func text(document any) string {
	value := reflect.ValueOf(document)
	if value.Kind() != reflect.Struct {
		return fmt.Sprintln(document)
	}
	var b strings.Builder
	for i := range value.NumField() {
		name, _, _ := strings.Cut(value.Type().Field(i).Tag.Get("json"), ",")
		field := value.Field(i)
		if field.Kind() != reflect.Slice {
			fmt.Fprintf(&b, "%s: %v\n", name, field.Interface())
			continue
		}
		for j := range field.Len() {
			b.WriteString(row(field.Index(j)))
		}
	}
	return b.String()
}

func row(item reflect.Value) string {
	if item.Kind() != reflect.Struct {
		return fmt.Sprintln(item.Interface())
	}
	cells := make([]string, item.NumField())
	for i := range cells {
		cells[i] = fmt.Sprint(item.Field(i).Interface())
	}
	return strings.Join(cells, "  ") + "\n"
}
