export type SettingsSourcePath =
  | 'src/components/SettingsModal.tsx'
  | 'src/components/UsagePanel.tsx'
  | 'server/usage-ledger.ts'

export declare const SETTINGS_SOURCE_TEMPLATE: 'web-fullstack'
export declare const SETTINGS_SOURCE_FILES: readonly SettingsSourcePath[]

export interface RenderSettingsSourceOptions {
  appName: string
}

export interface RenderedSettingsSourceFile {
  path: SettingsSourcePath
  content: string
  sha256: string
}

export interface RenderSettingsSourceResult {
  appName: string
  template: 'web-fullstack'
  kitVersion: string
  files: RenderedSettingsSourceFile[]
}

export interface CheckSettingsSourceOptions {
  targetDir: string
  appName: string
}

export type SettingsSourceCheckStatus = 'ok' | 'missing' | 'modified'

export type SettingsSourceCheckReason =
  | 'missing'
  | 'content-mismatch'
  | 'symlink-not-allowed'
  | 'not-a-regular-file'
  | 'path-escapes-target-dir'

export interface SettingsSourceCheckEntry {
  path: SettingsSourcePath
  status: SettingsSourceCheckStatus
  reason?: SettingsSourceCheckReason
  expectedSha256: string
  actualSha256: string | null
}

export interface CheckSettingsSourceResult {
  ok: boolean
  appName: string
  template: 'web-fullstack'
  kitVersion: string
  summary: {
    total: number
    ok: number
    missing: number
    modified: number
  }
  files: SettingsSourceCheckEntry[]
}

export declare function assertValidAppName(appName: string): string
export declare function renderSettingsSource(options: RenderSettingsSourceOptions): RenderSettingsSourceResult
export declare function checkSettingsSource(options: CheckSettingsSourceOptions): CheckSettingsSourceResult
