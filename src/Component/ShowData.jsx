import { useMemo, useState } from 'react'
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

const escapeCsv = (value) => {
  const str = String(value ?? '')
  return `"${str.replaceAll('"', '""')}"`
}

const ShowData = ({
  leaves,
  isHr,
  nowMs,
  loading,
  busyBulk,
  onStatusChange,
  onBulkStatusChange,
  onBulkDelete,
  onEdit,
  onDelete,
  onView,
  onReply,
  onNotify,
  editingId,
}) => {
  const [search, setSearch] = useState('')
  const [departmentFilter, setDepartmentFilter] = useState('')
  const [leaveTypeFilter, setLeaveTypeFilter] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [sortConfig, setSortConfig] = useState({ key: 'fromDate', direction: 'desc' })
  const [pageSize, setPageSize] = useState(5)
  const [currentPage, setCurrentPage] = useState(1)
  const [selectedIds, setSelectedIds] = useState([])

  const stats = useMemo(() => {
    return leaves.reduce(
      (acc, item) => {
        const status = (item.status || 'Pending').toLowerCase()
        acc.total += 1
        acc.totalDays += Number(item.totalDays || 0)
        if (status === 'approved' || status === 'accept') {
          acc.approved += 1
        } else if (status === 'rejected') {
          acc.rejected += 1
        } else {
          acc.pending += 1
        }
        return acc
      },
      { total: 0, pending: 0, approved: 0, rejected: 0, totalDays: 0 }
    )
  }, [leaves])

  const filteredAndSortedLeaves = useMemo(() => {
    const q = search.trim().toLowerCase()
    const filtered = leaves.filter((item) => {
      const matchesSearch =
        !q ||
        item.name.toLowerCase().includes(q) ||
        (item.email || '').toLowerCase().includes(q) ||
        (item.reason || '').toLowerCase().includes(q)
      const matchesDept =
        !departmentFilter || item.department === departmentFilter
      const matchesType =
        !leaveTypeFilter || item.leaveType === leaveTypeFilter
      const matchesStatus =
        !statusFilter ||
        (item.status || 'Pending').toLowerCase() === statusFilter.toLowerCase()
      return matchesSearch && matchesDept && matchesType && matchesStatus
    })

    const { key, direction } = sortConfig
    const multiplier = direction === 'asc' ? 1 : -1

    return [...filtered].sort((a, b) => {
      if (key === 'totalDays') {
        return (Number(a.totalDays || 0) - Number(b.totalDays || 0)) * multiplier
      }
      const valA = String(a[key] || '').toLowerCase()
      const valB = String(b[key] || '').toLowerCase()
      return valA.localeCompare(valB) * multiplier
    })
  }, [leaves, search, departmentFilter, leaveTypeFilter, statusFilter, sortConfig])

  const totalPages = Math.max(1, Math.ceil(filteredAndSortedLeaves.length / pageSize))
  const safePage = Math.min(currentPage, totalPages)
  const startIndex = (safePage - 1) * pageSize
  const paginatedLeaves = filteredAndSortedLeaves.slice(startIndex, startIndex + pageSize)

  const validFilteredIdSet = useMemo(
    () => new Set(filteredAndSortedLeaves.map((item) => item.id)),
    [filteredAndSortedLeaves]
  )
  const activeSelectedIds = selectedIds.filter((id) => validFilteredIdSet.has(id))
  const allPageSelected =
    paginatedLeaves.length > 0 &&
    paginatedLeaves.every((item) => activeSelectedIds.includes(item.id))

  const hasFilters = Boolean(
    search || departmentFilter || leaveTypeFilter || statusFilter
  )

  const clearFilters = () => {
    setSearch('')
    setDepartmentFilter('')
    setLeaveTypeFilter('')
    setStatusFilter('')
    setCurrentPage(1)
  }

  const handleSort = (key) => {
    setSortConfig((prev) =>
      prev.key === key
        ? { key, direction: prev.direction === 'asc' ? 'desc' : 'asc' }
        : { key, direction: 'asc' }
    )
    setCurrentPage(1)
  }

  const getSortIndicator = (key) => {
    if (sortConfig.key !== key) return '↕'
    return sortConfig.direction === 'asc' ? '↑' : '↓'
  }

  const getAriaSort = (key) => {
    if (sortConfig.key !== key) return 'none'
    return sortConfig.direction === 'asc' ? 'ascending' : 'descending'
  }

  const toggleRowSelection = (id) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    )
  }

  const togglePageSelection = () => {
    const pageIds = paginatedLeaves.map((item) => item.id)
    if (allPageSelected) {
      setSelectedIds((prev) => prev.filter((id) => !pageIds.includes(id)))
    } else {
      setSelectedIds((prev) => Array.from(new Set([...prev, ...pageIds])))
    }
  }

  const handleExportCsv = () => {
    if (filteredAndSortedLeaves.length === 0) {
      onNotify('No records available to export.', 'error')
      return
    }

    const headers = [
      'Employee',
      'Email',
      'Department',
      'Leave Type',
      'From Date',
      'To Date',
      'Total Days',
      'Reason',
      'Status',
      'Auto Rejected',
      'Submitted At',
      'Replied At',
    ]

    const rows = filteredAndSortedLeaves.map((item) =>
      [
        item.name,
        item.email || '',
        formatLabel(item.department),
        formatLabel(item.leaveType),
        item.fromDate,
        item.toDate,
        item.totalDays,
        item.reason || '',
        item.status,
        item.autoRejected ? 'Yes' : 'No',
        item.createdAt || '',
        item.repliedAt || '',
      ]
        .map(escapeCsv)
        .join(',')
    )

    const csvContent = [headers.map(escapeCsv).join(','), ...rows].join('\r\n')
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    const dateStamp = new Date().toISOString().slice(0, 10)
    link.href = url
    link.download = `leave-requests-${dateStamp}.csv`
    document.body.appendChild(link)
    link.click()
    link.remove()
    URL.revokeObjectURL(url)
    onNotify(`Exported ${filteredAndSortedLeaves.length} records to CSV.`)
  }

  const runBulkStatus = async (status) => {
    const ok = await onBulkStatusChange(activeSelectedIds, status)
    if (ok) setSelectedIds([])
  }

  const runBulkDelete = async () => {
    const ok = await onBulkDelete(activeSelectedIds)
    if (ok) setSelectedIds([])
  }

  return (
    <div className="records-section">
      <div className="stats-grid" aria-label="Leave summary statistics">
        <div className="stat-card">
          <span className="stat-label">Total Requests</span>
          <strong className="stat-value">{stats.total}</strong>
        </div>
        <div className="stat-card stat-pending">
          <span className="stat-label">Pending</span>
          <strong className="stat-value">{stats.pending}</strong>
        </div>
        <div className="stat-card stat-approved">
          <span className="stat-label">Approved</span>
          <strong className="stat-value">{stats.approved}</strong>
        </div>
        <div className="stat-card stat-rejected">
          <span className="stat-label">Rejected</span>
          <strong className="stat-value">{stats.rejected}</strong>
        </div>
        <div className="stat-card stat-days">
          <span className="stat-label">Total Days</span>
          <strong className="stat-value">{stats.totalDays}</strong>
        </div>
      </div>

      <div className="card">
        <div className="card-header">
          <div>
            <h2>{isHr ? 'Leave Records' : 'My Leave Requests'}</h2>
            <p className="card-subtitle">
              Showing {filteredAndSortedLeaves.length} of {leaves.length} records.
            </p>
          </div>
          <div className="header-actions">
            {hasFilters && (
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={clearFilters}
              >
                Clear Filters
              </button>
            )}
            {isHr && (
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={handleExportCsv}
                disabled={filteredAndSortedLeaves.length === 0}
              >
                Export CSV
              </button>
            )}
          </div>
        </div>

        <div className="filters-bar">
          <input
            type="search"
            className="filter-search"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value)
              setCurrentPage(1)
            }}
            placeholder="Search by name, email, or reason..."
            aria-label="Search leave requests"
          />

          <select
            value={departmentFilter}
            onChange={(e) => {
              setDepartmentFilter(e.target.value)
              setCurrentPage(1)
            }}
            aria-label="Filter by department"
          >
            <option value="">All Departments</option>
            <option value="developer">Developer</option>
            <option value="hr">HR</option>
            <option value="testing">Testing</option>
            <option value="support">Support</option>
          </select>

          <select
            value={leaveTypeFilter}
            onChange={(e) => {
              setLeaveTypeFilter(e.target.value)
              setCurrentPage(1)
            }}
            aria-label="Filter by leave type"
          >
            <option value="">All Leave Types</option>
            <option value="casual">Casual</option>
            <option value="sick">Sick</option>
            <option value="paid">Paid</option>
          </select>

          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value)
              setCurrentPage(1)
            }}
            aria-label="Filter by status"
          >
            <option value="">All Statuses</option>
            <option value="Pending">Pending</option>
            <option value="Approved">Approved</option>
            <option value="Rejected">Rejected</option>
          </select>
        </div>

        {isHr && activeSelectedIds.length > 0 && (
          <div className="bulk-bar" role="region" aria-label="Bulk actions">
            <span className="bulk-count">
              {activeSelectedIds.length} selected
            </span>
            <div className="bulk-actions">
              <button
                type="button"
                className="btn btn-success btn-sm"
                disabled={busyBulk}
                onClick={() => runBulkStatus('Approved')}
              >
                Approve Selected
              </button>
              <button
                type="button"
                className="btn btn-warning btn-sm"
                disabled={busyBulk}
                onClick={() => runBulkStatus('Rejected')}
              >
                Reject Selected
              </button>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                disabled={busyBulk}
                onClick={() => runBulkStatus('Pending')}
              >
                Reset Pending
              </button>
              <button
                type="button"
                className="btn btn-danger btn-sm"
                disabled={busyBulk}
                onClick={runBulkDelete}
              >
                Delete Selected
              </button>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                disabled={busyBulk}
                onClick={() => setSelectedIds([])}
              >
                Clear Selection
              </button>
            </div>
          </div>
        )}

        {loading ? (
          <div className="empty-state">Loading leave records...</div>
        ) : filteredAndSortedLeaves.length === 0 ? (
          <div className="empty-state">
            {leaves.length === 0
              ? 'No leave records yet. Submit a new request using the form above.'
              : 'No records match the selected filters.'}
          </div>
        ) : (
          <>
            <div className="table-wrap">
              <table className="leave-table">
                <thead>
                  <tr>
                    {isHr && (
                      <th className="col-check">
                        <input
                          type="checkbox"
                          checked={allPageSelected}
                          onChange={togglePageSelection}
                          aria-label="Select all rows on this page"
                        />
                      </th>
                    )}
                    <th aria-sort={getAriaSort('name')}>
                      <button
                        type="button"
                        className="sort-btn"
                        onClick={() => handleSort('name')}
                      >
                        Employee <span className="sort-icon">{getSortIndicator('name')}</span>
                      </button>
                    </th>
                    <th aria-sort={getAriaSort('department')}>
                      <button
                        type="button"
                        className="sort-btn"
                        onClick={() => handleSort('department')}
                      >
                        Department <span className="sort-icon">{getSortIndicator('department')}</span>
                      </button>
                    </th>
                    <th aria-sort={getAriaSort('leaveType')}>
                      <button
                        type="button"
                        className="sort-btn"
                        onClick={() => handleSort('leaveType')}
                      >
                        Type <span className="sort-icon">{getSortIndicator('leaveType')}</span>
                      </button>
                    </th>
                    <th aria-sort={getAriaSort('fromDate')}>
                      <button
                        type="button"
                        className="sort-btn"
                        onClick={() => handleSort('fromDate')}
                      >
                        From <span className="sort-icon">{getSortIndicator('fromDate')}</span>
                      </button>
                    </th>
                    <th aria-sort={getAriaSort('toDate')}>
                      <button
                        type="button"
                        className="sort-btn"
                        onClick={() => handleSort('toDate')}
                      >
                        To <span className="sort-icon">{getSortIndicator('toDate')}</span>
                      </button>
                    </th>
                    <th aria-sort={getAriaSort('totalDays')}>
                      <button
                        type="button"
                        className="sort-btn"
                        onClick={() => handleSort('totalDays')}
                      >
                        Days <span className="sort-icon">{getSortIndicator('totalDays')}</span>
                      </button>
                    </th>
                    <th>Reason</th>
                    <th aria-sort={getAriaSort('status')}>
                      <button
                        type="button"
                        className="sort-btn"
                        onClick={() => handleSort('status')}
                      >
                        Status <span className="sort-icon">{getSortIndicator('status')}</span>
                      </button>
                    </th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {paginatedLeaves.map((leave) => {
                    const statusLower = (leave.status || 'Pending').toLowerCase()
                    const isApproved =
                      statusLower === 'approved' || statusLower === 'accept'
                    const isRejected = statusLower === 'rejected'
                    const isPending = !isApproved && !isRejected
                    const isSelected = activeSelectedIds.includes(leave.id)
                    const remainingLabel = getRemainingTimeLabel(leave, nowMs)

                    return (
                      <tr
                        key={leave.id}
                        className={`${editingId === leave.id ? 'row-editing' : ''} ${
                          isSelected ? 'row-selected' : ''
                        }`}
                      >
                        {isHr && (
                          <td className="col-check">
                            <input
                              type="checkbox"
                              checked={isSelected}
                              onChange={() => toggleRowSelection(leave.id)}
                              aria-label={`Select leave request for ${leave.name}`}
                            />
                          </td>
                        )}
                        <td>
                          <div className="cell-employee">
                            <span className="cell-name">{leave.name}</span>
                            <span className="cell-email">
                              {leave.email || 'No email'}
                            </span>
                          </div>
                        </td>
                        <td>{formatLabel(leave.department)}</td>
                        <td>{formatLabel(leave.leaveType)}</td>
                        <td className="cell-nowrap">{leave.fromDate}</td>
                        <td className="cell-nowrap">{leave.toDate}</td>
                        <td>
                          <span className="days-chip">{leave.totalDays}</span>
                        </td>
                        <td className="cell-reason" title={leave.reason || '—'}>
                          {leave.reason || '—'}
                        </td>
                        <td>
                          <div className="cell-status">
                            <span className={`badge ${getStatusClass(leave.status)}`}>
                              {leave.status}
                            </span>
                            {leave.autoRejected && (
                              <span
                                className="status-hint status-hint-auto"
                                title={`Auto-rejected at ${formatDateTime(leave.autoRejectedAt)}`}
                              >
                                Auto-rejected (no reply)
                              </span>
                            )}
                            {isPending && leave.repliedAt && (
                              <span
                                className="status-hint status-hint-replied"
                                title={`Replied at ${formatDateTime(leave.repliedAt)}`}
                              >
                                Replied
                              </span>
                            )}
                            {isPending && !leave.repliedAt && remainingLabel && (
                              <span
                                className="status-hint status-hint-timer"
                                title={`Submitted at ${formatDateTime(leave.createdAt)}`}
                              >
                                {remainingLabel}
                              </span>
                            )}
                          </div>
                        </td>
                        <td>
                          <div className="action-group">
                            <button
                              type="button"
                              className="btn btn-outline btn-sm"
                              onClick={() => onView(leave)}
                            >
                              View
                            </button>
                            {isHr && (
                              <>
                                <button
                                  type="button"
                                  className="btn btn-reply btn-sm"
                                  onClick={() => onReply(leave)}
                                >
                                  Reply
                                </button>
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
                                {!isPending && (
                                  <button
                                    type="button"
                                    className="btn btn-outline btn-sm"
                                    onClick={() => onStatusChange(leave.id, 'Pending')}
                                  >
                                    Reset
                                  </button>
                                )}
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
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>

            <div className="pagination-bar">
              <div className="pagination-info">
                <span>
                  Page {safePage} of {totalPages}
                </span>
                <span className="pagination-divider">•</span>
                <span>
                  {startIndex + 1}–
                  {Math.min(startIndex + pageSize, filteredAndSortedLeaves.length)} of{' '}
                  {filteredAndSortedLeaves.length}
                </span>
              </div>

              <div className="pagination-controls">
                <label className="page-size-label" htmlFor="page-size">
                  Rows:
                </label>
                <select
                  id="page-size"
                  className="page-size-select"
                  value={pageSize}
                  onChange={(e) => {
                    setPageSize(Number(e.target.value))
                    setCurrentPage(1)
                  }}
                >
                  <option value={5}>5</option>
                  <option value={10}>10</option>
                  <option value={20}>20</option>
                </select>

                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  disabled={safePage <= 1}
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                >
                  Previous
                </button>
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  disabled={safePage >= totalPages}
                  onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                >
                  Next
                </button>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  )
}

export default ShowData
