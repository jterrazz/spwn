import SwiftUI

// value: the gestures of the panel, each handed to its host: an act on a need by its id, a machine folded or unfolded,
// value: the window opened, Spwn quit.
struct Gestures {
    let act: (Act, String) -> Void
    let fold: (String) -> Void
    let window: () -> Void
    let quit: () -> Void
}

// value: the width of the panel, 340 pt.
let panelWidth: CGFloat = 340

// invariant: the view draws a `Drawn` and holds no state of its own: every word, symbol and act is the drawing's, so
// invariant: the stories that prove the drawing prove what this view shows. What needs you and the machines scroll, each
// invariant: in its own part, once they are taller than it (`Folded`), and each opening of the panel shows their start.
struct PanelView: View {
    let drawn: Drawn
    let acting: String?
    let opened: Int
    let gestures: Gestures

    var body: some View {
        Folded {
            VStack(alignment: .leading, spacing: 0) {
                header
                if let notice = drawn.notice {
                    Text(notice)
                        .font(.system(size: 12))
                        .foregroundStyle(.secondary)
                        .lineLimit(6)
                        .padding(.horizontal, 16)
                        .padding(.bottom, 10)
                        .fixedSize(horizontal: false, vertical: true)
                }
            }
            VStack(alignment: .leading, spacing: 0) {
                if !drawn.rows.isEmpty {
                    section("Needs you")
                    scrolling {
                        ForEach(drawn.rows, id: \.id) { row in
                            need(row)
                        }
                    }
                }
            }
            VStack(alignment: .leading, spacing: 0) {
                if !drawn.machines.isEmpty {
                    section("Machines")
                    scrolling {
                        ForEach(drawn.machines, id: \.id) { machine in
                            self.machine(machine)
                        }
                    }
                }
            }
            VStack(alignment: .leading, spacing: 0) {
                if let acting {
                    Text(acting)
                        .font(.system(size: 12))
                        .foregroundStyle(.secondary)
                        .lineLimit(4)
                        .padding(.horizontal, 16)
                        .padding(.top, 8)
                        .fixedSize(horizontal: false, vertical: true)
                }
                Divider().padding(.top, 8)
                footer
            }
        }
        .id(opened)
        .frame(width: panelWidth, alignment: .leading)
    }

    func scrolling(@ViewBuilder _ rows: () -> some View) -> some View {
        ScrollView(.vertical) {
            VStack(alignment: .leading, spacing: 0) { rows() }
                .frame(maxWidth: .infinity, alignment: .leading)
        }
        .scrollBounceBehavior(.basedOnSize)
        .scrollIndicatorsFlash(onAppear: true)
    }

    var mark: Image {
        Image(nsImage: Glyph.image(
            drawn.item.form, side: Glyph.panel, dimmed: drawn.item.dimmed, next: drawn.item.next, label: drawn.item.label
        )).renderingMode(.template)
    }

    var header: some View {
        HStack(alignment: .firstTextBaseline, spacing: 8) {
            mark
                .font(.system(size: 14, weight: .medium))
            VStack(alignment: .leading, spacing: 2) {
                Text(drawn.header.line)
                    .font(.system(size: 13, weight: .semibold))
                    .lineLimit(4)
                    .fixedSize(horizontal: false, vertical: true)
                if let under = drawn.header.under {
                    Text(under)
                        .font(.system(size: 12))
                        .foregroundStyle(.secondary)
                        .lineLimit(6)
                        .fixedSize(horizontal: false, vertical: true)
                }
            }
            Spacer(minLength: 0)
        }
        .padding(.horizontal, 16)
        .padding(.top, 14)
        .padding(.bottom, 10)
    }

    func section(_ title: String) -> some View {
        Text(title)
            .font(.system(size: 11, weight: .semibold))
            .foregroundStyle(.secondary)
            .padding(.horizontal, 16)
            .padding(.top, 8)
            .padding(.bottom, 4)
    }

    func need(_ row: Row) -> some View {
        HStack(alignment: .firstTextBaseline, spacing: 8) {
            Image(systemName: row.symbol)
                .font(.system(size: 12))
                .frame(width: 16)
            VStack(alignment: .leading, spacing: 2) {
                Text(row.says)
                    .font(.system(size: 13))
                    .fixedSize(horizontal: false, vertical: true)
                Text(row.unread ? "\(row.place) · its check could not be read" : row.place)
                    .font(.system(size: 11))
                    .foregroundStyle(.secondary)
                if !row.repair.isEmpty {
                    Text(row.repair)
                        .font(.system(size: 11))
                        .foregroundStyle(.secondary)
                        .fixedSize(horizontal: false, vertical: true)
                }
                HStack(spacing: 6) {
                    ForEach(row.acts, id: \.self) { act in
                        Button(act == .fix ? "Fix" : "Clear") { gestures.act(act, row.id) }
                            .controlSize(.small)
                    }
                }
                .padding(.top, 2)
            }
            Spacer(minLength: 0)
        }
        .padding(.horizontal, 16)
        .padding(.vertical, 6)
    }

    func machine(_ machine: Machine) -> some View {
        VStack(alignment: .leading, spacing: 2) {
            Button {
                gestures.fold(machine.name)
            } label: {
                HStack(spacing: 6) {
                    Image(systemName: machine.unfolded ? "chevron.down" : "chevron.right")
                        .font(.system(size: 9, weight: .semibold))
                        .frame(width: 16)
                        .opacity(machine.far ? 0 : 1)
                        .accessibilityHidden(machine.far)
                    Text(machine.name).font(.system(size: 13))
                    Spacer(minLength: 8)
                    Text(machine.needs)
                        .font(.system(size: 12))
                        .foregroundStyle(.secondary)
                }
                .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .allowsHitTesting(!machine.far)
            ForEach(machine.lines, id: \.self) { line in
                Text(line)
                    .font(.system(size: 11))
                    .foregroundStyle(.secondary)
                    .padding(.leading, 22)
                    .fixedSize(horizontal: false, vertical: true)
            }
        }
        .padding(.leading, machine.under ? 32 : 16)
        .padding(.trailing, 16)
        .padding(.vertical, 4)
    }

    var footer: some View {
        HStack {
            Button(drawn.footer[0]) { gestures.window() }
            Spacer()
            Button(drawn.footer[1]) { gestures.quit() }
        }
        .buttonStyle(.borderless)
        .font(.system(size: 13))
        .padding(.horizontal, 16)
        .padding(.vertical, 10)
    }
}
