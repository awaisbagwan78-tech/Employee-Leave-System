export const AUTO_REJECT_DAYS = 2
export const AUTO_REJECT_MS = AUTO_REJECT_DAYS * 24 * 60 * 60 * 1000

export const parseTimestamp = (value) => {
  if (!value) return null
  const ms = new Date(value).getTime()
  return Number.isNaN(ms) ? null : ms
}

export const isExpiredPending = (leave, nowMs = Date.now()) => {
  if (!leave) return false
  if ((leave.status || 'Pending').toLowerCase() !== 'pending') return false
  if (leave.repliedAt) return false
  const createdMs = parseTimestamp(leave.createdAt)
  if (createdMs === null) return false
  return nowMs - createdMs >= AUTO_REJECT_MS
}

export const getRemainingTimeLabel = (leave, nowMs = Date.now()) => {
  if (!leave || (leave.status || 'Pending').toLowerCase() !== 'pending') return ''
  if (leave.repliedAt) return 'Replied'
  const createdMs = parseTimestamp(leave.createdAt)
  if (createdMs === null) return ''

  const remainingMs = createdMs + AUTO_REJECT_MS - nowMs
  if (remainingMs <= 0) return 'Overdue'

  const totalMinutes = Math.ceil(remainingMs / (60 * 1000))
  const days = Math.floor(totalMinutes / (60 * 24))
  const hours = Math.floor((totalMinutes % (60 * 24)) / 60)
  const minutes = totalMinutes % 60

  if (days > 0) return `${days}d ${hours}h left`
  if (hours > 0) return `${hours}h ${minutes}m left`
  return `<1h left`
}

export const formatDateTime = (value) => {
  const ms = parseTimestamp(value)
  if (ms === null) return '—'
  return new Date(ms).toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}
