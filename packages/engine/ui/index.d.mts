export interface MenuTheme {
  align?: 'left' | 'center' | 'right'
  width?: number
  gap?: number
  radius?: number
  shade?: number
  surface?: string
  accent?: string
}
type Label = { id: string; text: string; icon?: string }
export type MenuItem =
  | { type: 'divider'; id: string }
  | ({ type: 'title' | 'text' | 'badge' } & Label)
  | ({ type: 'button'; variant?: 'primary' | 'normal' | 'quiet'; action: string } & Label)
  | ({ type: 'switch'; value: boolean; action?: string } & Label)
  | ({ type: 'range'; value: number; min?: number; max?: number; action?: string } & Label)
export interface MenuPage {
  id: string
  name: string
  items: MenuItem[]
}
export interface Menu {
  version: 1
  theme?: MenuTheme
  pages: MenuPage[]
}
export type Values = Record<string, number | boolean>
export interface Action {
  id: string
  action: string
  type: 'button' | 'switch' | 'range'
  value?: number | boolean
  page: string
  values: Values
}
export interface Options {
  page?: string
  values?: Values
  autoFocus?: boolean
  trapFocus?: boolean
  restoreFocus?: boolean
  backLabel?: string
  dividerLabel?: string
  onAction?: (event: Action) => void
  onCancel?: () => void
  /** In edit mode a click selects a widget without activating it. */
  onSelect?: (id: string) => void
  selected?: string
}
export interface MenuView {
  readonly host: HTMLDivElement
  readonly page: string
  readonly values: Values
  focus(id?: string): void
  open(id: string): void
  back(): boolean
  select(id: string): boolean
  dispose(): void
}
export interface MenuIcon {
  readonly id: string
  readonly name: string
  readonly group: string
}
export const iconLicense: string
export const iconVersion: string
export const menuIcons: readonly MenuIcon[]
export function icon(id: string, doc?: Document): SVGSVGElement
export function findIcons(query?: string): MenuIcon[]
export function inspectMenu(input: unknown): Required<Menu> & { theme: Required<MenuTheme> }
export function menuRoute(input: Menu, actions: readonly string[]): string[] | null
export function mountMenu(parent: HTMLElement, source: Menu, options?: Options): MenuView
