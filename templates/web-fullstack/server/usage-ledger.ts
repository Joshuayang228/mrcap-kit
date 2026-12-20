import fs from 'node:fs/promises'
import path from 'node:path'
import type { LLMUsageReport } from 'mrcap-llm'
import { writeJsonAtomic, DEFAULT_DATA_DIR } from './json-store.js'
export interface UsageRecord extends LLMUsageReport { timestamp: string }
export interface UsageSummary { requests: number; successes: number; failures: number; promptTokens: number; completionTokens: number; cacheTokens: number; recent: UsageRecord[] }
const usagePath = (dir = DEFAULT_DATA_DIR) => path.join(dir, 'usage.json')
export async function readUsage(dir = DEFAULT_DATA_DIR): Promise<UsageRecord[]> { try { const value = JSON.parse(await fs.readFile(usagePath(dir), 'utf8')); return Array.isArray(value) ? value : [] } catch (error) { if ((error as NodeJS.ErrnoException).code === 'ENOENT') return []; throw error } }
export async function appendUsage(report: LLMUsageReport, dir = DEFAULT_DATA_DIR): Promise<void> { const records = await readUsage(dir); records.push({ ...report, timestamp: new Date().toISOString() }); await writeJsonAtomic(usagePath(dir), records.slice(-2000)) }
export async function summarizeUsage(dir = DEFAULT_DATA_DIR): Promise<UsageSummary> { const start = new Date(); start.setHours(0, 0, 0, 0); const records = (await readUsage(dir)).filter(r => r.timestamp >= start.toISOString()); return { requests: records.length, successes: records.filter(r => r.ok).length, failures: records.filter(r => !r.ok).length, promptTokens: records.reduce((n, r) => n + (r.usage?.promptTokens ?? 0), 0), completionTokens: records.reduce((n, r) => n + (r.usage?.completionTokens ?? 0), 0), cacheTokens: records.reduce((n, r) => n + (r.usage?.cacheReadTokens ?? 0) + (r.usage?.cacheCreationTokens ?? 0), 0), recent: records.slice(-8).reverse() } }

