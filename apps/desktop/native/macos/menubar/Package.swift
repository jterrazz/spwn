// swift-tools-version:6.0
import PackageDescription

let package = Package(
    name: "MenuBar",
    platforms: [.macOS("26.0")],
    products: [
        .library(name: "MenuBar", type: .static, targets: ["MenuBar"]),
        .executable(name: "menubar-stories", targets: ["Stories"]),
    ],
    targets: [
        .target(name: "MenuBar", path: "sources/panel"),
        .executableTarget(name: "Stories", dependencies: ["MenuBar"], path: "sources/stories"),
    ],
    swiftLanguageModes: [.v5]
)
