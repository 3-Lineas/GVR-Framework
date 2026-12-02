import { RequestContext } from '../context/request-context.js'

export type LogLevel = 'debug' | 'info' | 'warning' | 'error'

function emit(level: LogLevel, message: string, meta?: Record<string, unknown>): void {
  const ctx = RequestContext.tryGet()
  const payload = {
    level,
    message,
    timestamp: new Date().toISOString(),
    requestId: ctx?.requestId,
    route: ctx?.route?.name ?? ctx?.route?.pattern,
    ...meta,
  }

  const line = JSON.stringify(payload)
  if (level === 'error') {
    console.error(line)
  } else if (level === 'warning') {
    console.warn(line)
  } else {
    console.log(line)
  }
}

export const Log = {
  debug: (message: string, meta?: Record<string, unknown>) => emit('debug', message, meta),
  info: (message: string, meta?: Record<string, unknown>) => emit('info', message, meta),
  warning: (message: string, meta?: Record<string, unknown>) => emit('warning', message, meta),
  error: (message: string, meta?: Record<string, unknown>) => emit('error', message, meta),
}
