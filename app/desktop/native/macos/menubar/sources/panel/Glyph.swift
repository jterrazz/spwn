import AppKit

// invariant: the item's mark is M2 Plein, the silhouette of the Dock icon B Écho filled with its eye knocked out, drawn
// invariant: from the SVGs of `icons/source/` point for point in an 18 pt frame, black on alpha, a template macOS tints
// invariant: for the bar it sits in. It has four forms and never a number: the ghost alone; with a dot at its bottom
// invariant: right corner when something needs you, whatever the count; with three dots knocked out in turn in place of
// invariant: its eye while an operation runs; dimmed and slashed when no engine answers. Each form is drawn at 18 pt,
// invariant: the bar's, and 16 pt, the panel's, and the stories hold each to the renders of its SVG at 1x and 2x (plan
// invariant: amendments 161, 165 and 172).
public enum Glyph {
    public enum Form: String, CaseIterable {
        case plain = "spwn.ghost"
        case need = "spwn.ghost.need"
        case wave = "spwn.ghost.wave"
        case slashed = "spwn.ghost.slashed"
    }

    public static let side: CGFloat = 18
    public static let panel: CGFloat = 16

    // value: the wave's three dots lit in turn, each a hole knocked out of the body to that level: at phase 0 the left
    // value: dot is the faintest and the right one fully open, and each phase moves the open dot one place to the right.
    public static let levels: [CGFloat] = [0.4, 0.7, 1]
    public static let phases = 3
    static let waveDots: [CGFloat] = [6.05, 9, 11.95]
    static let waveRow: CGFloat = 7.772
    static let waveRadius: CGFloat = 1.48

    // value: the ghost on the 18 pt frame: its head's two cubics from the left wall to the right, and the hem of three
    // value: lobes and two notches of one radius.
    static let wall = (left: CGFloat(1.594), right: CGFloat(16.406), foot: CGFloat(15.519), shoulder: CGFloat(8.606))
    static let crown = (top: CGFloat(1.2), reach: CGFloat(3.866), lean: CGFloat(4.26), lean2: CGFloat(13.74))
    static let hem: CGFloat = 1.481
    // value: how far a curve may stray from its true line when flattened, in points: the default 0.6 cuts a corner of
    // value: a 16 px mark by a quarter of a pixel.
    static let flatness: CGFloat = 0.01
    static let eye = NSPoint(x: 10.876, y: 7.372)
    static let eyeRadius: CGFloat = 2.814

    // value: the need's dot at the ghost's bottom right corner, and the room cut around it so it reads apart from the body.
    static let dot = NSPoint(x: 15.1, y: 14.9)
    static let dotRadius: CGFloat = 2.7
    static let room: CGFloat = 4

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
            context.setBlendMode(.destinationOut)
            for (at, x) in waveDots.enumerated() {
                let level = levels[(at + phases - phase % phases) % phases]
                NSColor.black.withAlphaComponent(level).setFill()
                circle(NSPoint(x: x, y: waveRow), waveRadius).fill()
            }
            context.setBlendMode(.normal)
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

    static func ghost(eye: Bool) {
        let middle: CGFloat = 9
        let body = NSBezierPath()
        body.move(to: NSPoint(x: wall.left, y: wall.foot))
        body.line(to: NSPoint(x: wall.left, y: wall.shoulder))
        body.curve(
            to: NSPoint(x: middle, y: crown.top), controlPoint1: NSPoint(x: wall.left, y: crown.reach),
            controlPoint2: NSPoint(x: crown.lean, y: crown.top)
        )
        body.curve(
            to: NSPoint(x: wall.right, y: wall.shoulder), controlPoint1: NSPoint(x: crown.lean2, y: crown.top),
            controlPoint2: NSPoint(x: wall.right, y: crown.reach)
        )
        body.line(to: NSPoint(x: wall.right, y: wall.foot))
        let hemCenters: [CGFloat] = [14.925, 11.9625, 9, 6.0375, 3.075]
        for (at, center) in hemCenters.enumerated() {
            let lobe = at % 2 == 0
            body.appendArc(
                withCenter: NSPoint(x: center, y: wall.foot), radius: hem, startAngle: 0, endAngle: 180, clockwise: !lobe
            )
        }
        body.close()
        body.flatness = flatness
        NSColor.black.set()
        body.fill()
        if eye, let context = NSGraphicsContext.current?.cgContext {
            context.setBlendMode(.clear)
            circle(Glyph.eye, eyeRadius).fill()
            context.setBlendMode(.normal)
        }
    }

    static func circle(_ center: NSPoint, _ radius: CGFloat) -> NSBezierPath {
        let path = NSBezierPath(ovalIn: NSRect(x: center.x - radius, y: center.y - radius, width: radius * 2, height: radius * 2))
        path.flatness = flatness
        return path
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
