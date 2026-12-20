import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import axios from 'axios'
import Form from './Component/Form'
import ShowData from './Component/ShowData'
import LeaveDetailsModal from './Component/LeaveDetailsModal'
import Login from './Component/Login'
import {
  clearSession,
  isHrUser,
  loadSession,
  saveSession,
} from './utils/auth'
import { AUTO_REJECT_DAYS, isExpiredPending } from './utils/leaveTiming'
import './App.css'

const API_URL = 'http://localhost:8000/leaves'
const THEME_STORAGE_KEY = 'leave-app-theme'
const AUTO_CHECK_INTERVAL_MS = 60 * 1000

const getInitialTheme = () => {
  try {
    const saved = window.localStorage.getItem(THEME_STORAGE_KEY)
    if (saved === 'light' || saved === 'dark') return saved
  } catch {
    // Ignore storage access errors
  }
  if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: dark)').matches) {
    return 'dark'
  }
  return 'light'
}

const normalizeLeave = (item) => ({
  ...item,
  email: item.email || '',
  fromDate: item.fromDate || item.fromData || '',
  toDate: item.toDate || '',
  totalDays: Number(item.totalDays ?? item.totalDAys ?? 0),
  reason: item.reason || '',
  status: item.status || 'Pending',
  createdAt: item.createdAt || null,
  repliedAt: item.repliedAt || null,
  autoRejected: Boolean(item.autoRejected),
  autoRejectedAt: item.autoRejectedAt || null,
})

function App() {
  const [theme, setTheme] = useState(getInitialTheme)
  const [currentUser, setCurrentUser] = useState(loadSession)
  const [leaves, setLeaves] = useState([])
  const [nowMs, setNowMs] = useState(() => Date.now())
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [editingLeave, setEditingLeave] = useState(null)
  const [selectedModal, setSelectedModal] = useState(null) // { leaveId, focusReply }
  const [submitting, setSubmitting] = useState(false)
  const [busyBulk, setBusyBulk] = useState(false)
  const [toast, setToast] = useState(null)
  const formSectionRef = useRef(null)
  const toastTimerRef = useRef(null)
  const autoRejectInFlightRef = useRef(false)

  const isHr = isHrUser(currentUser)

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme)
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, theme)
    } catch {
      // Ignore storage access errors
    }
  }, [theme])

  const showToast = useCallback((message, type = 'success') => {
    if (toastTimerRef.current) {
      clearTimeout(toastTimerRef.current)
    }
    setToast({ message, type })
    toastTimerRef.current = setTimeout(() => {
      setToast(null)
    }, 3600)
  }, [])

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) {
        clearTimeout(toastTimerRef.current)
      }
    }
  }, [])

  const applyAutoReject = useCallback(
    async (list) => {
      const currentNow = Date.now()
      const expired = list.filter((item) => isExpiredPending(item, currentNow))
      if (expired.length === 0 || autoRejectInFlightRef.current) {
        return list
      }

      autoRejectInFlightRef.current = true
      const rejectedAt = new Date(currentNow).toISOString()

      try {
        await Promise.all(
          expired.map((item) =>
            axios.patch(`${API_URL}/${item.id}`, {
              status: 'Rejected',
              autoRejected: true,
              autoRejectedAt: rejectedAt,
            })
          )
        )

        const expiredIds = new Set(expired.map((item) => item.id))
        showToast(
          `${expired.length} pending ${expired.length === 1 ? 'request was' : 'requests were'} automatically rejected after ${AUTO_REJECT_DAYS} days with no reply.`,
          'warning'
        )
        return list.map((item) =>
          expiredIds.has(item.id)
            ? {
                ...item,
                status: 'Rejected',
                autoRejected: true,
                autoRejectedAt: rejectedAt,
              }
            : item
        )
      } catch {
        return list
      } finally {
        autoRejectInFlightRef.current = false
      }
    },
    [showToast]
  )

  const fetchLeaves = useCallback(async () => {
    try {
      setError('')
      const res = await axios.get(API_URL)
      const normalized = Array.isArray(res.data) ? res.data.map(normalizeLeave) : []
      const processed = await applyAutoReject(normalized)
      setNowMs(Date.now())
      setLeaves(processed)
    } catch {
      setError(
        'Unable to load leave records. Please make sure json-server is running on port 8000.'
      )
    } finally {
      setLoading(false)
    }
  }, [applyAutoReject])

  useEffect(() => {
    if (!currentUser) return
    let active = true
    const load = async () => {
      try {
        setLoading(true)
        const res = await axios.get(API_URL)
        if (!active) return
        const normalized = Array.isArray(res.data) ? res.data.map(normalizeLeave) : []
        const processed = await applyAutoReject(normalized)
        if (!active) return
        setNowMs(Date.now())
        setLeaves(processed)
        setError('')
      } catch {
        if (!active) return
        setError(
          'Unable to load leave records. Please make sure json-server is running on port 8000.'
        )
      } finally {
        if (active) setLoading(false)
      }
    }
    load()
    return () => {
      active = false
    }
  }, [currentUser, applyAutoReject])

  useEffect(() => {
    if (!currentUser) return
    const intervalId = setInterval(() => {
      setNowMs(Date.now())
      setLeaves((prev) => {
        const hasExpired = prev.some((item) => isExpiredPending(item, Date.now()))
        if (hasExpired) {
          applyAutoReject(prev).then((updated) => setLeaves(updated))
        }
        return prev
      })
    }, AUTO_CHECK_INTERVAL_MS)

    return () => clearInterval(intervalId)
  }, [currentUser, applyAutoReject])

  const visibleLeaves = useMemo(() => {
    if (!currentUser) return []
    if (isHr) return leaves
    const emailLower = currentUser.email.toLowerCase()
    return leaves.filter(
      (item) => (item.email || '').toLowerCase() === emailLower
    )
  }, [leaves, currentUser, isHr])

  const requireHrAuthorization = () => {
    if (!isHr) {
      showToast('Unauthorized: Only HR Admin accounts can perform this action.', 'error')
      return false
    }
    return true
  }

  const handleAuthenticated = (user, rememberMe) => {
    const safeUser = saveSession(user, rememberMe)
    setCurrentUser(safeUser)
    setEditingLeave(null)
    setSelectedModal(null)
    showToast(
      `Welcome, ${safeUser.name} (${safeUser.role === 'hr' ? 'HR Admin' : 'Employee'}).`
    )
  }

  const handleLogout = () => {
    clearSession()
    setCurrentUser(null)
    setLeaves([])
    setEditingLeave(null)
    setSelectedModal(null)
    setError('')
    showToast('Signed out successfully.')
  }

  const handleSaveLeave = async (formData) => {
    setSubmitting(true)
    try {
      if (editingLeave) {
        if (!requireHrAuthorization()) return false
        await axios.put(`${API_URL}/${editingLeave.id}`, {
          ...editingLeave,
          ...formData,
          id: editingLeave.id,
        })
        setEditingLeave(null)
        showToast('Leave request updated successfully.')
      } else {
        const payload = isHr
          ? formData
          : {
              ...formData,
              name: currentUser.name,
              email: currentUser.email,
            }
        await axios.post(API_URL, {
          ...payload,
          status: 'Pending',
          createdAt: new Date().toISOString(),
          repliedAt: null,
          autoRejected: false,
          autoRejectedAt: null,
        })
        showToast('New leave request added successfully.')
      }
      await fetchLeaves()
      return true
    } catch {
      showToast('Failed to save the request. Please check the server.', 'error')
      return false
    } finally {
      setSubmitting(false)
    }
  }

  const buildStatusPayload = (status) => {
    if (status === 'Pending') {
      return {
        status: 'Pending',
        createdAt: new Date().toISOString(),
        repliedAt: null,
        autoRejected: false,
        autoRejectedAt: null,
      }
    }
    return {
      status,
      autoRejected: false,
      autoRejectedAt: null,
    }
  }

  const handleStatusChange = async (id, status) => {
    if (!requireHrAuthorization()) return
    try {
      await axios.patch(`${API_URL}/${id}`, buildStatusPayload(status))
      await fetchLeaves()
      showToast(
        status === 'Pending'
          ? 'Leave request reset to Pending (2-day reply timer restarted).'
          : `Leave request marked as ${status}.`
      )
    } catch {
      showToast('Failed to update status.', 'error')
    }
  }

  const handleMarkReplied = async (id, silent = false) => {
    if (!requireHrAuthorization()) return
    try {
      await axios.patch(`${API_URL}/${id}`, {
        repliedAt: new Date().toISOString(),
      })
      await fetchLeaves()
      if (!silent) {
        showToast('Marked as replied. Auto-rejection is disabled for this request.')
      }
    } catch {
      if (!silent) {
        showToast('Failed to mark request as replied.', 'error')
      }
    }
  }

  const handleBulkStatusChange = async (ids, status) => {
    if (!requireHrAuthorization()) return false
    if (ids.length === 0) return false
    setBusyBulk(true)
    try {
      const payload = buildStatusPayload(status)
      await Promise.all(ids.map((id) => axios.patch(`${API_URL}/${id}`, payload)))
      await fetchLeaves()
      showToast(
        status === 'Pending'
          ? `${ids.length} ${ids.length === 1 ? 'request' : 'requests'} reset to Pending (2-day timer restarted).`
          : `${ids.length} ${ids.length === 1 ? 'request' : 'requests'} marked as ${status}.`
      )
      return true
    } catch {
      showToast('Failed to update selected requests.', 'error')
      return false
    } finally {
      setBusyBulk(false)
    }
  }

  const handleDelete = async (leave) => {
    if (!requireHrAuthorization()) return
    const confirmed = window.confirm(
      `Are you sure you want to delete the leave request for "${leave.name}"?`
    )
    if (!confirmed) return

    try {
      await axios.delete(`${API_URL}/${leave.id}`)
      if (editingLeave?.id === leave.id) {
        setEditingLeave(null)
      }
      if (selectedModal?.leaveId === leave.id) {
        setSelectedModal(null)
      }
      await fetchLeaves()
      showToast('Leave request deleted successfully.')
    } catch {
      showToast('Failed to delete leave request.', 'error')
    }
  }

  const handleBulkDelete = async (ids) => {
    if (!requireHrAuthorization()) return false
    if (ids.length === 0) return false
    const confirmed = window.confirm(
      `Are you sure you want to delete ${ids.length} selected leave ${ids.length === 1 ? 'request' : 'requests'}?`
    )
    if (!confirmed) return false

    setBusyBulk(true)
    try {
      await Promise.all(ids.map((id) => axios.delete(`${API_URL}/${id}`)))
      if (editingLeave && ids.includes(editingLeave.id)) {
        setEditingLeave(null)
      }
      if (selectedModal && ids.includes(selectedModal.leaveId)) {
        setSelectedModal(null)
      }
      await fetchLeaves()
      showToast(
        `${ids.length} ${ids.length === 1 ? 'request' : 'requests'} deleted successfully.`
      )
      return true
    } catch {
      showToast('Failed to delete selected requests.', 'error')
      return false
    } finally {
      setBusyBulk(false)
    }
  }

  const handleEdit = (leave) => {
    if (!requireHrAuthorization()) return
    setSelectedModal(null)
    setEditingLeave(leave)
    formSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  const handleCancelEdit = () => {
    setEditingLeave(null)
  }

  const handleOpenModal = (leave, focusReply = false) => {
    if (focusReply && !requireHrAuthorization()) return
    setSelectedModal({ leaveId: leave.id, focusReply })
  }

  const toggleTheme = () => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))
  }

  if (!currentUser) {
    return (
      <>
        {toast && (
          <div
            className={`toast toast-${toast.type}`}
            role="status"
            aria-live="polite"
          >
            <span>{toast.message}</span>
            <button
              type="button"
              className="toast-close"
              onClick={() => setToast(null)}
              aria-label="Close notification"
            >
              ×
            </button>
          </div>
        )}
        <Login
          onAuthenticated={handleAuthenticated}
          theme={theme}
          onToggleTheme={toggleTheme}
        />
      </>
    )
  }

  const activeModalLeave = selectedModal
    ? visibleLeaves.find((item) => item.id === selectedModal.leaveId) ?? null
    : null

  return (
    <div className="app-shell">
      <header className="app-header">
        <div className="app-header-top">
          <div>
            <p className="app-eyebrow">
              {isHr ? 'HR Admin Portal' : 'Employee Portal'}
            </p>
            <h1>Employee Leave Management</h1>
            <p className="app-subtitle">
              {isHr
                ? 'Submit, edit, approve, reject, filter, export, and reply to employee leave requests in one place.'
                : 'Submit your leave requests and track approval status in real time.'}
            </p>
            <p className="auto-reject-policy">
              Auto-reject rule: Pending requests with no reply after {AUTO_REJECT_DAYS} days are automatically rejected.
            </p>
          </div>

          <div className="header-right-controls">
            <div className="user-badge">
              <div className="user-badge-info">
                <span className="user-badge-name">{currentUser.name}</span>
                <span className="user-badge-email">{currentUser.email}</span>
              </div>
              <span className={`role-pill ${isHr ? 'role-hr' : 'role-employee'}`}>
                {isHr ? 'HR Admin' : 'Employee'}
              </span>
            </div>

            <div className="header-btn-row">
              <button
                type="button"
                className="theme-toggle"
                onClick={toggleTheme}
                aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
              >
                {theme === 'dark' ? '☀ Light Mode' : '☾ Dark Mode'}
              </button>
              <button
                type="button"
                className="theme-toggle logout-btn"
                onClick={handleLogout}
              >
                Sign Out
              </button>
            </div>
          </div>
        </div>
      </header>

      {toast && (
        <div
          className={`toast toast-${toast.type}`}
          role="status"
          aria-live="polite"
        >
          <span>{toast.message}</span>
          <button
            type="button"
            className="toast-close"
            onClick={() => setToast(null)}
            aria-label="Close notification"
          >
            ×
          </button>
        </div>
      )}

      {error && (
        <div className="alert-error" role="alert">
          <span>{error}</span>
          <button type="button" className="btn btn-outline btn-sm" onClick={fetchLeaves}>
            Retry
          </button>
        </div>
      )}

      <main className="app-main">
        <section ref={formSectionRef}>
          <Form
            key={`${editingLeave?.id ?? 'new'}-${currentUser.id}`}
            editingLeave={editingLeave}
            currentUser={currentUser}
            isHr={isHr}
            onSave={handleSaveLeave}
            onCancelEdit={handleCancelEdit}
            submitting={submitting}
          />
        </section>

        <section>
          <ShowData
            leaves={visibleLeaves}
            isHr={isHr}
            nowMs={nowMs}
            loading={loading}
            busyBulk={busyBulk}
            onStatusChange={handleStatusChange}
            onBulkStatusChange={handleBulkStatusChange}
            onBulkDelete={handleBulkDelete}
            onEdit={handleEdit}
            onDelete={handleDelete}
            onView={(leave) => handleOpenModal(leave, false)}
            onReply={(leave) => handleOpenModal(leave, true)}
            onNotify={showToast}
            editingId={editingLeave?.id ?? null}
          />
        </section>
      </main>

      {activeModalLeave && (
        <LeaveDetailsModal
          key={`${activeModalLeave.id}-${activeModalLeave.status}-${activeModalLeave.repliedAt || ''}-${selectedModal?.focusReply ? 'reply' : 'view'}`}
          leave={activeModalLeave}
          isHr={isHr}
          nowMs={nowMs}
          focusReply={Boolean(selectedModal?.focusReply)}
          onClose={() => setSelectedModal(null)}
          onStatusChange={handleStatusChange}
          onMarkReplied={handleMarkReplied}
          onEdit={handleEdit}
          onDelete={handleDelete}
          onNotify={showToast}
        />
      )}
    </div>
  )
}

export default App
