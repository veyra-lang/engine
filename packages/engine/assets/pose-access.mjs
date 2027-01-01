// Adapter access to private transforms. Vertex buffers remain owned by the
// pose player. An adapter can replace a sampled transform before skinning.
export const poseAccess = new WeakMap()
