/**
 * Pure types of the session-report domain: the wire contract of the
 * cross-session report folded from durable Session logs. Counts, timestamps,
 * and model identities only — the fold never reads message content, so no
 * conversation text can appear in a report.
 *
 * @module @deepseek-ai/dsh-session-report/types
 */

/** Token totals of one scope, summed over `assistant/message` usage records. */
export interface SessionReportUsage {
  /** Input tokens not served by the provider cache. */
  readonly uncachedInputTokens: number
  /** Tokens produced by the model. */
  readonly outputTokens: number
  /** Input tokens served from the provider cache. */
  readonly cacheReadTokens: number
  /** Input tokens written into the provider cache. */
  readonly cacheWriteTokens: number
}

/** Model call count for one provider/model pair. */
export interface SessionReportModelUsage {
  /** Provider id from the message source, e.g. `deepseek-official`. */
  readonly provider: string
  /** Model id from the message source, e.g. `deepseek-flash`. */
  readonly model: string
  /** `assistant/message` events carrying usage from this pair. */
  readonly calls: number
}

/** One stored Session folded into report figures. */
export interface SessionReportSession {
  /** Stored Session id. */
  readonly id: string
  /** Header creation time, epoch milliseconds. */
  readonly createdAt: number
  /** Earliest event time carrying a timestamp; equals `createdAt` when none does. */
  readonly firstActiveAt: number
  /** Latest event time carrying a timestamp; equals `createdAt` when none does. */
  readonly lastActiveAt: number
  /** `turn/start` events. */
  readonly turns: number
  /** Turns containing at least one `user/message` whose source kind is `user`. */
  readonly turnsUserStarted: number
  /** `user/message` events from the human user. */
  readonly userMessages: number
  /** `user/message` events from any other source (context injections, scheduled or agent-entered prompts). */
  readonly injectedMessages: number
  /** `assistant/message` events. */
  readonly assistantMessages: number
  /** `tool/call` events. */
  readonly toolCalls: number
  /** `tool/result` events whose message reports `isError`. */
  readonly toolFailures: number
  /** `assistant/message` events carrying `usage`. */
  readonly llmCalls: number
  /** Token sums over the usage-carrying messages. */
  readonly usage: SessionReportUsage
  /** Usage-carrying messages grouped by model source; unknown-source calls are omitted. */
  readonly models: readonly SessionReportModelUsage[]
  /** Summed model wall time (`step/start` → `assistant/message`) over steps that assembled a message. */
  readonly llmMs: number
  /** Summed tool wall time over `tool/call` → `tool/result` pairs matched by callId. */
  readonly toolMs: number
  /** Summed first-token latency (`step/start` → first stream record) over `ttftSteps`. */
  readonly ttftMs: number
  /** Steps carrying a recorded first stream token. */
  readonly ttftSteps: number
  /** Summed decode wall time (first stream token → `assistant/message`) over steps that also report output tokens. */
  readonly decodeMs: number
  /** Summed provider output tokens over the same decode-timed steps. */
  readonly decodeTokens: number
  /** This session's message counts per local hour, all 24 in order. */
  readonly hours: readonly SessionReportHour[]
  /** This session's message counts per weekday, index 0 = Sunday. */
  readonly weekdays: readonly [number, number, number, number, number, number, number]
}

/** Message counts for one local calendar day, in the report time zone. */
export interface SessionReportDay {
  /** Local calendar date, `YYYY-MM-DD`. */
  readonly date: string
  /** Human `user/message` events that day. */
  readonly userMessages: number
  /** `assistant/message` events that day. */
  readonly assistantMessages: number
  /** Output tokens reported that day. */
  readonly outputTokens: number
}

/** Message counts for one local hour of the day, pooled across all days. */
export interface SessionReportHour {
  /** Local hour, 0–23. */
  readonly hour: number
  /** Human `user/message` events in this hour. */
  readonly userMessages: number
  /** `assistant/message` events in this hour. */
  readonly assistantMessages: number
}

/** Whole-report sums over the readable sessions. */
export interface SessionReportTotals extends SessionReportUsage {
  /** Stored sessions whose log folded successfully. */
  readonly sessions: number
  /** Stored sessions whose log could not be read or folded. */
  readonly unreadable: number
  readonly turns: number
  readonly turnsUserStarted: number
  readonly userMessages: number
  readonly injectedMessages: number
  readonly assistantMessages: number
  readonly toolCalls: number
  readonly toolFailures: number
  readonly llmCalls: number
  readonly llmMs: number
  readonly toolMs: number
  readonly ttftMs: number
  readonly ttftSteps: number
  readonly decodeMs: number
  readonly decodeTokens: number
}

/** The complete cross-session report; the single payload of `collect()`. */
export interface SessionReportData {
  /** Wall time of report generation, epoch milliseconds. */
  readonly generatedAt: number
  /** IANA time zone the day/hour/weekday buckets were computed in. */
  readonly timeZone: string
  /** Readable sessions, newest `createdAt` first. */
  readonly sessions: readonly SessionReportSession[]
  /** Days carrying at least one counted message, oldest first. */
  readonly days: readonly SessionReportDay[]
  /** All 24 hours, in order. */
  readonly hours: readonly SessionReportHour[]
  /** Message counts per weekday, index 0 = Sunday. */
  readonly weekdays: readonly [number, number, number, number, number, number, number]
  /** Consecutive active-day streaks ending at the report day. */
  readonly streak: { readonly current: number; readonly longest: number }
  readonly totals: SessionReportTotals
}
