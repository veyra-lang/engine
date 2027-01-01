import type { VM } from '@veyra-lang/veyra'
import type { Nav, GridOptions, NavLimits } from './index.mjs'
export interface RouteGrid extends Nav {
  /** True for a built, valid index on a uniform grid with no diagonals. */
  readonly routesReady: boolean
  /** Size of the four direction tables and connected components, excluding ordinary navigation state. */
  readonly routeBytes: number
  /** False falls back to normal A* until a suitable map is built. */
  prepareRoutes(): boolean
}
export function routesSource(logic?: string, limits?: Partial<NavLimits>): string
export function bindRoutes(vm: VM): RouteGrid
export function createRouteGrid(options?: GridOptions): RouteGrid
