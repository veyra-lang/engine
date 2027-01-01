// A surface patch is portable only if the engine has produced its second
// shader from the same validated expression graph. Arbitrary hooks stay GL.
export const surfaceKernels = new WeakMap()
export const parameterLimit = 32
