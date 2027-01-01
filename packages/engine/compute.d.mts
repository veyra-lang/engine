import type { VM } from '@veyra-lang/veyra'
import type { SceneRenderer } from './render/device.mjs'

export interface ComputeStats {
  /** Submitted passes. */
  iterations: number
  /** Persistent WebGPU storage, excluding the small parameter block. */
  storageBytes: number
  readbackBytes: number
  uploaded: number
  downloaded: number
}
export interface ComputeField {
  readonly rows: number
  readonly columns: readonly string[]
  readonly backend: 'wasm' | 'webgpu'
  readonly stats: ComputeStats
  run(...args: (number | undefined)[]): void
  repeat(count: number, ...args: (number | undefined)[]): void
  /** Overwrite device storage with the current inputs and outputs of the VM. */
  upload(): void
  /** Copies a coherent slice without mutating the host VM. */
  read(
    columns?: readonly string[],
    first?: number,
    count?: number,
  ): Promise<Record<string, Float32Array>>
  dispose(): void
}
export function createComputeField(
  vm: VM,
  name: string,
  options?: { renderer?: SceneRenderer; backend?: 'auto' | 'webgpu' | 'wasm' },
): ComputeField
