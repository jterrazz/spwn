import AppKit

// invariant: the item's mark is the ghost of version A, which the Dock icon no longer draws, drawn from the SVGs of `icons/source/` point for point:
// invariant: its body stroked at 9 and its eye filled at 10 on the ghost's 96 grid, leaning back 9°, in an 18 pt
// invariant: frame, black on alpha, a template macOS tints for the bar it sits in. It has four forms and never a
// invariant: number: the ghost alone; with a dot at its corner when something needs you, whatever the count; with three
// invariant: dots lit in turn in place of its eye while an operation runs; dimmed and slashed when no engine answers.
// invariant: Each form is drawn at 18 pt, the bar's, and 16 pt, the panel's, and the stories hold each to the renders
// invariant: of its SVG at 1x and 2x (plan amendments 161 and 165).
public enum Glyph {
    public enum Form: String, CaseIterable {
        case plain = "spwn.ghost"
        case need = "spwn.ghost.need"
        case wave = "spwn.ghost.wave"
        case slashed = "spwn.ghost.slashed"
    }

    public static let side: CGFloat = 18
    public static let panel: CGFloat = 16

    // value: the wave's three dots lit in turn: at phase 0 the left dot is the faintest and the right one full, and
    // value: each phase moves the full dot one place to the right.
    public static let levels: [CGFloat] = [0.4, 0.7, 1]
    public static let phases = 3

    // value: the need's dot at the ghost's top right corner, and the room cut around it so it reads apart from the head.
    static let dot = NSPoint(x: 14.8, y: 3.2)
    static let dotRadius: CGFloat = 2.7
    static let room: CGFloat = 4.3

    // value: the slash from bottom left to top right, the gap cut along it, and how much of the ghost is left under it.
    static let slash = (from: NSPoint(x: 3, y: 15), to: NSPoint(x: 15, y: 3))
    static let slashWidth: CGFloat = 2
    static let gap: CGFloat = 4.6
    public static let dimmed: CGFloat = 0.45

    // value: a dimmed mark is the form drawn whole, then its ink cut to `dimmed`: the engine may be alive and silent.
    public static func image(
        _ form: Form, side: CGFloat = side, phase: Int = 0, dimmed: Bool = false, label: String
    ) -> NSImage {
        let image = NSImage(size: NSSize(width: side, height: side), flipped: true) { _ in
            guard let context = NSGraphicsContext.current?.cgContext else { return false }
            context.saveGState()
            context.scaleBy(x: side / Glyph.side, y: side / Glyph.side)
            context.setAlpha(dimmed ? Glyph.dimmed : 1)
            context.beginTransparencyLayer(auxiliaryInfo: nil)
            draw(form, phase: phase, in: context)
            context.endTransparencyLayer()
            context.restoreGState()
            return true
        }
        image.isTemplate = true
        image.accessibilityDescription = label
        return image
    }

    static func draw(_ form: Form, phase: Int, in context: CGContext) {
        NSColor.black.set()
        switch form {
        case .plain:
            ghost(eye: true)
        case .need:
            ghost(eye: true)
            context.setBlendMode(.clear)
            circle(dot, room).fill()
            context.setBlendMode(.normal)
            circle(dot, dotRadius).fill()
        case .wave:
            ghost(eye: false)
            for (at, x) in ([35.6, 48, 60.4] as [CGFloat]).enumerated() {
                let level = levels[(at + phases - phase % phases) % phases]
                NSColor.black.withAlphaComponent(level).setFill()
                let one = circle(NSPoint(x: x, y: 50), 5.8)
                one.transform(using: grid as AffineTransform)
                one.fill()
            }
        case .slashed:
            context.saveGState()
            context.setAlpha(dimmed)
            context.beginTransparencyLayer(auxiliaryInfo: nil)
            ghost(eye: true)
            context.endTransparencyLayer()
            context.restoreGState()
            context.setBlendMode(.clear)
            line(gap).stroke()
            context.setBlendMode(.normal)
            line(slashWidth).stroke()
        }
    }

    static var grid: NSAffineTransform {
        let grid = NSAffineTransform()
        grid.translateX(by: 9, yBy: 9.2)
        grid.scale(by: 0.235)
        grid.translateX(by: -48, yBy: -50)
        grid.translateX(by: 48, yBy: 50)
        grid.rotate(byDegrees: -9)
        grid.translateX(by: -48, yBy: -50)
        return grid
    }

    static func ghost(eye: Bool) {
        let body = NSBezierPath()
        body.move(to: NSPoint(x: 24, y: 72))
        body.line(to: NSPoint(x: 24, y: 44))
        body.appendArc(withCenter: NSPoint(x: 48, y: 44), radius: 24, startAngle: 180, endAngle: 360, clockwise: false)
        body.line(to: NSPoint(x: 72, y: 72))
        for center in [64, 48, 32] as [CGFloat] {
            body.appendArc(withCenter: NSPoint(x: center, y: 72), radius: 8, startAngle: 0, endAngle: 180, clockwise: false)
        }
        body.close()
        body.transform(using: grid as AffineTransform)
        body.lineWidth = 9 * 0.235
        body.lineCapStyle = .round
        body.lineJoinStyle = .round
        NSColor.black.set()
        body.stroke()
        if eye {
            let eye = circle(NSPoint(x: 55, y: 45), 10)
            eye.transform(using: grid as AffineTransform)
            eye.fill()
        }
    }

    static func circle(_ center: NSPoint, _ radius: CGFloat) -> NSBezierPath {
        NSBezierPath(ovalIn: NSRect(x: center.x - radius, y: center.y - radius, width: radius * 2, height: radius * 2))
    }

    static func line(_ width: CGFloat) -> NSBezierPath {
        let path = NSBezierPath()
        path.move(to: slash.from)
        path.line(to: slash.to)
        path.lineWidth = width
        path.lineCapStyle = .round
        NSColor.black.set()
        return path
    }
}
