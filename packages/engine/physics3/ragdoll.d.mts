import type { ModelPose, PoseKey } from '../assets/index.mjs'
import type { World3, BodyOptions, Vec3 } from './index.mjs'
export interface RagdollBone {
  from: PoseKey
  to: PoseKey
  mass?: number
  radius?: number
  hinge?: { axis: Vec3; limits?: readonly [number, number] }
}
export interface RagdollOptions extends Pick<
  BodyOptions,
  'velocity' | 'layer' | 'accepts' | 'friction' | 'restitution' | 'linearDamping' | 'angularDamping'
> {
  bones: readonly RagdollBone[]
}
export interface Ragdoll {
  readonly bodies: Readonly<Record<number, number>>
  readonly joints: readonly number[]
  /** Apply the current physics state after animation and IK, before skinning. */
  sync(weight?: number): void
  dispose(): void
}
export function createRagdoll(world: World3, pose: ModelPose, options: RagdollOptions): Ragdoll
