// invariant: the engine's start gives back the rights a killed child of a plan may have left by what the engine hands
// it, once, and runs nothing when it hands nothing, as it does while no plan with an admin step runs on This Mac. It
// answers whether anything ran.
export async function forgetting<Kernel>(
    forget: ((kernel: Kernel) => Promise<void>) | undefined,
    kernel: Kernel,
): Promise<boolean> {
    if (forget === undefined) {
        return false;
    }
    await forget(kernel);
    return true;
}
