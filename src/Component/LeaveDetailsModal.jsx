import { useEffect, useRef, useState } from 'react'
import { formatDateTime, getRemainingTimeLabel } from '../utils/leaveTiming'

const formatLabel = (value) => {
  if (!value) return '—'
  if (value.toLowerCase() === 'hr') return 'HR'
  return value.charAt(0).toUpperCase() + value.slice(1)
}

const getStatusClass = (status) => {
  switch ((status || '').toLowerCase()) {
    case 'approved':
    case 'accept':
      return 'badge-approved'
    case 'rejected':
      return 'badge-rejected'
    default:
      return 'badge-pending'
  }
}

const buildDefaultReply = (leave) => {
  const status = (leave.status || 'Pending').toLowerCase()
  const range = `${leave.fromDate} to ${leave.toDate} (${leave.totalDays} ${
    leave.totalDays === 1 ? 'day' : 'days'
  })`

  if (status === 'approved' || status === 'accept') {
    return `Hi ${leave.name},\n\nYour ${formatLabel(leave.leaveType)} leave request from ${range} has been approved.\n\nBest regards,\nHR Team`
  }
  if (status === 'rejected') {
    return `Hi ${leave.name},\n\nThank you for submitting your ${formatLabel(leave.leaveType)} leave request for ${range}. Unfortunately, we are unable to approve it at this time. Please reach out if you would like to discuss alternative dates.\n\nBest regards,\nHR Team`
  }
  return `Hi ${leave.name},\n\nWe have received your ${formatLabel(leave.leaveType)} leave request from ${range} and it is currently under review. We will update you shortly.\n\nBest regards,\nHR Team`
}

const LeaveDetailsModal = ({
  leave,
  isHr,
  nowMs,
  focusReply,
  onClose,
  onStatusChange,
  onMarkReplied,
  onEdit,
  onDelete,
  onNotify,
}) => {
  const [replyTo, setReplyTo] = useState(leave.email || '')
  const [subject, setSubject] = useState(
    `Leave Request Update (${leave.status}): ${leave.fromDate} to ${leave.toDate}`
  )
  const [message, setMessage] = useState(() => buildDefaultReply(leave))
  const replyInputRef = useRef(null)

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [onClose])

  useEffect(() => {
    if (focusReply) {
      replyInputRef.current?.focus()
      replyInputRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    }
  }, [focusReply])

  const statusLower = (leave.status || 'Pending').toLowerCase()
  const isApproved = statusLower === 'approved' || statusLower === 'accept'
  const isRejected = statusLower === 'rejected'
  const isPending = !isApproved && !isRejected
  const remainingLabel = getRemainingTimeLabel(leave, nowMs)

  const trimmedEmail = replyTo.trim()
  const mailtoHref = trimmedEmail
    ? `mailto:${encodeURIComponent(trimmedEmail)}?subject=${encodeURIComponent(
        subject
      )}&body=${encodeURIComponent(message)}`
    : ''

  const handleCopyReply = async () => {
    const fullText = `To: ${trimmedEmail || '(no email)'}\nSubject: ${subject}\n\n${message}`
    try {
      await navigator.clipboard.writeText(fullText)
      onNotify('Reply email copied to clipboard.')
    } catch {
      onNotify('Unable to copy automatically. Please copy the text manually.', 'error')
    }
  }

  return (
    <div
      className="modal-backdrop"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div
        className="modal-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby="leave-modal-title"
      >
        <div className="modal-header">
          <div>
            <p className="modal-eyebrow">Leave Request Details</p>
            <h2 id="leave-modal-title">{leave.name}</h2>
            <p className="card-subtitle">
              {leave.email || 'No email address saved'}
            </p>
          </div>
          <div className="modal-header-right">
            <span className={`badge ${getStatusClass(leave.status)}`}>
              {leave.status}
            </span>
            <button
              type="button"
              className="modal-close"
              onClick={onClose}
              aria-label="Close modal"
            >
              ×
            </button>
          </div>
        </div>

        <div className="modal-body">
          <div className="details-grid">
            <div className="detail-item">
              <span className="detail-label">Department</span>
              <span className="detail-value">{formatLabel(leave.department)}</span>
            </div>
            <div className="detail-item">
              <span className="detail-label">Leave Type</span>
              <span className="detail-value">{formatLabel(leave.leaveType)}</span>
            </div>
            <div className="detail-item">
              <span className="detail-label">From Date</span>
              <span className="detail-value">{leave.fromDate}</span>
            </div>
            <div className="detail-item">
              <span className="detail-label">To Date</span>
              <span className="detail-value">{leave.toDate}</span>
            </div>
            <div className="detail-item">
              <span className="detail-label">Total Days</span>
              <span className="detail-value">
                {leave.totalDays} {leave.totalDays === 1 ? 'day' : 'days'}
              </span>
            </div>
            <div className="detail-item">
              <span className="detail-label">Request ID</span>
              <span className="detail-value">{leave.id}</span>
            </div>
            <div className="detail-item">
              <span className="detail-label">Submitted</span>
              <span className="detail-value">{formatDateTime(leave.createdAt)}</span>
            </div>
            <div className="detail-item">
              <span className="detail-label">Reply Status</span>
              <span className="detail-value">
                {leave.repliedAt
                  ? `Replied (${formatDateTime(leave.repliedAt)})`
                  : leave.autoRejected
                    ? `Auto-rejected (${formatDateTime(leave.autoRejectedAt)})`
                    : isPending && remainingLabel
                      ? `No reply (${remainingLabel})`
                      : 'No reply recorded'}
              </span>
            </div>
            <div className="detail-item">
              <span className="detail-label">Status Type</span>
              <span className="detail-value">
                {leave.autoRejected ? 'Auto-Rejected' : 'Manual / Pending'}
              </span>
            </div>
          </div>

          <div className="detail-reason-box">
            <span className="detail-label">Reason</span>
            <p>{leave.reason || 'No reason provided.'}</p>
          </div>

          {isHr ? (
            <>
              <div className="modal-quick-actions">
                <button
                  type="button"
                  className="btn btn-success btn-sm"
                  disabled={isApproved}
                  onClick={() => onStatusChange(leave.id, 'Approved')}
                >
                  Accept
                </button>
                <button
                  type="button"
                  className="btn btn-warning btn-sm"
                  disabled={isRejected}
                  onClick={() => onStatusChange(leave.id, 'Rejected')}
                >
                  Reject
                </button>
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  disabled={isPending}
                  onClick={() => onStatusChange(leave.id, 'Pending')}
                >
                  Reset to Pending
                </button>
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={() => onEdit(leave)}
                >
                  Edit
                </button>
                <button
                  type="button"
                  className="btn btn-danger btn-sm"
                  onClick={() => onDelete(leave)}
                >
                  Delete
                </button>
              </div>

              <div className="reply-box">
                <div className="reply-box-header">
                  <h3>Direct Reply Email</h3>
                  <span className="reply-note">Opens your default email app</span>
                </div>

                <div className="reply-fields">
                  <div className="form-field">
                    <label htmlFor="reply-to">To Email</label>
                    <input
                      id="reply-to"
                      type="email"
                      value={replyTo}
                      onChange={(e) => setReplyTo(e.target.value)}
                      placeholder="employee@company.com"
                    />
                  </div>
                  <div className="form-field">
                    <label htmlFor="reply-subject">Subject</label>
                    <input
                      id="reply-subject"
                      type="text"
                      value={subject}
                      onChange={(e) => setSubject(e.target.value)}
                    />
                  </div>
                  <div className="form-field">
                    <label htmlFor="reply-message">Message</label>
                    <textarea
                      ref={replyInputRef}
                      id="reply-message"
                      rows={5}
                      value={message}
                      onChange={(e) => setMessage(e.target.value)}
                    />
                  </div>
                </div>

                <div className="form-actions">
                  {trimmedEmail ? (
                    <a
                      href={mailtoHref}
                      className="btn btn-primary btn-sm"
                      onClick={() => {
                        onMarkReplied(leave.id, true)
                        onNotify(`Opening email app for ${trimmedEmail} and marked as replied.`)
                      }}
                    >
                      Open in Email App
                    </a>
                  ) : (
                    <button type="button" className="btn btn-primary btn-sm" disabled>
                      Enter an Email to Reply
                    </button>
                  )}
                  {isPending && !leave.repliedAt && (
                    <button
                      type="button"
                      className="btn btn-reply btn-sm"
                      onClick={() => onMarkReplied(leave.id)}
                    >
                      Mark as Replied
                    </button>
                  )}
                  <button
                    type="button"
                    className="btn btn-outline btn-sm"
                    onClick={handleCopyReply}
                  >
                    Copy Reply
                  </button>
                </div>
              </div>
            </>
          ) : (
            <div className="employee-readonly-note">
              Only HR Admin accounts can approve, reject, reply, edit, or delete leave requests.
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

export default LeaveDetailsModal
