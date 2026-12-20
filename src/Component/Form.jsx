import { useState } from 'react'

const EMPTY_FORM = {
  name: '',
  email: '',
  department: '',
  leaveType: '',
  fromDate: '',
  toDate: '',
  reason: '',
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

const calculateDays = (fromDate, toDate) => {
  if (!fromDate || !toDate) return 0
  const [fy, fm, fd] = fromDate.split('-').map(Number)
  const [ty, tm, td] = toDate.split('-').map(Number)
  const start = new Date(fy, fm - 1, fd)
  const end = new Date(ty, tm - 1, td)
  return Math.round((end - start) / (1000 * 60 * 60 * 24)) + 1
}

const Form = ({ editingLeave, currentUser, isHr, onSave, onCancelEdit, submitting }) => {
  const [form, setForm] = useState(() =>
    editingLeave
      ? {
          name: editingLeave.name || '',
          email: editingLeave.email || '',
          department: editingLeave.department || '',
          leaveType: editingLeave.leaveType || '',
          fromDate: editingLeave.fromDate || '',
          toDate: editingLeave.toDate || '',
          reason: editingLeave.reason || '',
        }
      : !isHr && currentUser
        ? {
            ...EMPTY_FORM,
            name: currentUser.name || '',
            email: currentUser.email || '',
          }
        : EMPTY_FORM
  )
  const [validationError, setValidationError] = useState('')

  const totalDays = calculateDays(form.fromDate, form.toDate)
  const hasInvalidDateRange = Boolean(form.fromDate && form.toDate && totalDays <= 0)

  const handleChange = (e) => {
    const { name, value } = e.target
    setValidationError('')
    setForm((prev) => ({ ...prev, [name]: value }))
  }

  const handleSubmit = async (e) => {
    e.preventDefault()

    const trimmedName = form.name.trim()
    const trimmedEmail = form.email.trim()
    const trimmedReason = form.reason.trim()

    if (!trimmedName) {
      setValidationError('Employee name is required.')
      return
    }
    if (!trimmedEmail || !EMAIL_PATTERN.test(trimmedEmail)) {
      setValidationError('Please enter a valid employee email address.')
      return
    }
    if (totalDays <= 0) {
      setValidationError('To Date must be on or after From Date.')
      return
    }
    if (!trimmedReason) {
      setValidationError('Please provide a reason for the leave.')
      return
    }

    const ok = await onSave({
      name: trimmedName,
      email: trimmedEmail,
      department: form.department,
      leaveType: form.leaveType,
      fromDate: form.fromDate,
      toDate: form.toDate,
      totalDays,
      reason: trimmedReason,
      status: editingLeave ? editingLeave.status : 'Pending',
    })

    if (ok && !editingLeave) {
      setForm(
        !isHr && currentUser
          ? {
              ...EMPTY_FORM,
              name: currentUser.name || '',
              email: currentUser.email || '',
            }
          : EMPTY_FORM
      )
      setValidationError('')
    }
  }

  return (
    <div className="card form-card">
      <div className="card-header">
        <div>
          <h2>{editingLeave ? 'Edit Leave Request' : 'New Leave Request'}</h2>
          <p className="card-subtitle">
            {editingLeave
              ? `Updating the leave request for "${editingLeave.name}".`
              : 'Fill out the form below to submit an employee leave request.'}
          </p>
        </div>
        {totalDays > 0 && (
          <span className="days-pill">
            {totalDays} {totalDays === 1 ? 'Day' : 'Days'}
          </span>
        )}
      </div>

      {validationError && (
        <div className="inline-error" role="alert">
          {validationError}
        </div>
      )}

      <form onSubmit={handleSubmit} className="leave-form" noValidate>
        <div className="form-grid">
          <div className="form-field">
            <label htmlFor="name">Employee Name</label>
            <input
              id="name"
              type="text"
              name="name"
              value={form.name}
              onChange={handleChange}
              placeholder="e.g. Rahul Sharma"
              readOnly={!isHr}
              className={!isHr ? 'readonly-input' : undefined}
              required
            />
          </div>

          <div className="form-field">
            <label htmlFor="email">Employee Email</label>
            <input
              id="email"
              type="email"
              name="email"
              value={form.email}
              onChange={handleChange}
              placeholder="e.g. rahul@company.com"
              readOnly={!isHr}
              className={!isHr ? 'readonly-input' : undefined}
              required
            />
          </div>

          <div className="form-field">
            <label htmlFor="department">Department</label>
            <select
              id="department"
              name="department"
              value={form.department}
              onChange={handleChange}
              required
            >
              <option value="">Select Department</option>
              <option value="developer">Developer</option>
              <option value="hr">HR</option>
              <option value="testing">Testing</option>
              <option value="support">Support</option>
            </select>
          </div>

          <div className="form-field">
            <label htmlFor="leaveType">Leave Type</label>
            <select
              id="leaveType"
              name="leaveType"
              value={form.leaveType}
              onChange={handleChange}
              required
            >
              <option value="">Select Leave Type</option>
              <option value="casual">Casual</option>
              <option value="sick">Sick</option>
              <option value="paid">Paid</option>
            </select>
          </div>

          <div className="form-field">
            <label htmlFor="fromDate">From Date</label>
            <input
              id="fromDate"
              type="date"
              name="fromDate"
              value={form.fromDate}
              onChange={handleChange}
              required
            />
          </div>

          <div className="form-field">
            <label htmlFor="toDate">To Date</label>
            <input
              id="toDate"
              type="date"
              name="toDate"
              value={form.toDate}
              min={form.fromDate || undefined}
              onChange={handleChange}
              required
            />
            {hasInvalidDateRange && (
              <span className="field-hint-error">
                To Date cannot be earlier than From Date.
              </span>
            )}
          </div>

          <div className="form-field">
            <label htmlFor="totalDays">Total Days</label>
            <input
              id="totalDays"
              type="text"
              value={totalDays > 0 ? `${totalDays} ${totalDays === 1 ? 'day' : 'days'}` : '—'}
              readOnly
              className="readonly-input"
            />
          </div>

          <div className="form-field form-field-reason">
            <label htmlFor="reason">Reason</label>
            <textarea
              id="reason"
              name="reason"
              value={form.reason}
              onChange={handleChange}
              rows={2}
              maxLength={250}
              placeholder="Enter a brief reason for the leave..."
              required
            />
          </div>
        </div>

        <div className="form-actions">
          <button
            type="submit"
            className="btn btn-primary"
            disabled={submitting || !form.department || !form.leaveType || !form.fromDate || !form.toDate}
          >
            {submitting
              ? 'Saving...'
              : editingLeave
                ? 'Update Leave'
                : 'Submit Leave Request'}
          </button>

          {editingLeave && (
            <button
              type="button"
              className="btn btn-outline"
              onClick={onCancelEdit}
              disabled={submitting}
            >
              Cancel Edit
            </button>
          )}
        </div>
      </form>
    </div>
  )
}

export default Form
