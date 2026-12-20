import { useState } from 'react'
import axios from 'axios'
import { USERS_API_URL, hashPassword, sanitizeUser } from '../utils/auth'

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

const Login = ({ onAuthenticated, theme, onToggleTheme }) => {
  const [mode, setMode] = useState('login') // 'login' | 'register'
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [rememberMe, setRememberMe] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')

  const switchMode = (nextMode) => {
    setMode(nextMode)
    setError('')
    setPassword('')
    setConfirmPassword('')
  }

  const fillDemo = (demoEmail, demoPassword) => {
    setMode('login')
    setEmail(demoEmail)
    setPassword(demoPassword)
    setError('')
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')

    const trimmedEmail = email.trim().toLowerCase()
    if (!EMAIL_PATTERN.test(trimmedEmail)) {
      setError('Please enter a valid email address.')
      return
    }
    if (password.length < 6) {
      setError('Password must be at least 6 characters long.')
      return
    }

    setSubmitting(true)
    try {
      const passwordHash = await hashPassword(password)

      if (mode === 'login') {
        const res = await axios.get(USERS_API_URL, {
          params: { email: trimmedEmail },
        })
        const users = Array.isArray(res.data) ? res.data : []
        const matched = users.find(
          (user) =>
            String(user.email || '').toLowerCase() === trimmedEmail &&
            user.passwordHash === passwordHash
        )

        if (!matched) {
          setError('Invalid email or password. Please try again.')
          return
        }

        onAuthenticated(sanitizeUser(matched), rememberMe)
      } else {
        const trimmedName = name.trim()
        if (!trimmedName) {
          setError('Full name is required.')
          return
        }
        if (password !== confirmPassword) {
          setError('Passwords do not match.')
          return
        }

        const existingRes = await axios.get(USERS_API_URL, {
          params: { email: trimmedEmail },
        })
        const existing = Array.isArray(existingRes.data) ? existingRes.data : []
        const emailTaken = existing.some(
          (user) => String(user.email || '').toLowerCase() === trimmedEmail
        )
        if (emailTaken) {
          setError('An account with this email already exists.')
          return
        }

        // Self-registered accounts are always created with the restricted 'employee' role
        const createdRes = await axios.post(USERS_API_URL, {
          name: trimmedName,
          email: trimmedEmail,
          role: 'employee',
          passwordHash,
        })

        onAuthenticated(sanitizeUser(createdRes.data), rememberMe)
      }
    } catch {
      setError(
        'Unable to reach the authentication service. Please verify json-server is running on port 8000.'
      )
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="auth-shell">
      <div className="auth-topbar">
        <button
          type="button"
          className="btn btn-outline btn-sm"
          onClick={onToggleTheme}
          aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
        >
          {theme === 'dark' ? '☀ Light Mode' : '☾ Dark Mode'}
        </button>
      </div>

      <div className="auth-card">
        <div className="auth-banner">
          <p className="app-eyebrow">HR Portal Access</p>
          <h1>Employee Leave Management</h1>
          <p className="auth-banner-text">
            Authorized HR accounts can review, approve, reject, export, and reply to all leave requests. Employees can submit and track their own requests.
          </p>
        </div>

        <div className="auth-body">
          <div className="auth-tabs" role="tablist" aria-label="Authentication mode">
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'login'}
              className={`auth-tab ${mode === 'login' ? 'active' : ''}`}
              onClick={() => switchMode('login')}
            >
              Sign In
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'register'}
              className={`auth-tab ${mode === 'register' ? 'active' : ''}`}
              onClick={() => switchMode('register')}
            >
              Employee Sign Up
            </button>
          </div>

          {error && (
            <div className="inline-error" role="alert">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="auth-form" noValidate>
            {mode === 'register' && (
              <div className="form-field">
                <label htmlFor="auth-name">Full Name</label>
                <input
                  id="auth-name"
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Priya Verma"
                  required
                />
              </div>
            )}

            <div className="form-field">
              <label htmlFor="auth-email">Email Address</label>
              <input
                id="auth-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="hr@company.com"
                autoComplete="email"
                required
              />
            </div>

            <div className="form-field">
              <label htmlFor="auth-password">Password</label>
              <input
                id="auth-password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
                autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                required
              />
            </div>

            {mode === 'register' && (
              <div className="form-field">
                <label htmlFor="auth-confirm-password">Confirm Password</label>
                <input
                  id="auth-confirm-password"
                  type="password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter your password"
                  autoComplete="new-password"
                  required
                />
              </div>
            )}

            <label className="remember-row">
              <input
                type="checkbox"
                checked={rememberMe}
                onChange={(e) => setRememberMe(e.target.checked)}
              />
              <span>Keep me signed in on this device</span>
            </label>

            <button
              type="submit"
              className="btn btn-primary auth-submit"
              disabled={submitting}
            >
              {submitting
                ? mode === 'login'
                  ? 'Signing in...'
                  : 'Creating account...'
                : mode === 'login'
                  ? 'Sign In'
                  : 'Create Employee Account'}
            </button>
          </form>

          <div className="demo-creds">
            <p className="demo-creds-title">Demo Accounts</p>
            <div className="demo-cred-row">
              <div>
                <strong>HR Admin:</strong> hr@company.com / hr123456
              </div>
              <button
                type="button"
                className="btn btn-reply btn-sm"
                onClick={() => fillDemo('hr@company.com', 'hr123456')}
              >
                Use HR
              </button>
            </div>
            <div className="demo-cred-row">
              <div>
                <strong>Employee:</strong> awais@example.com / emp123456
              </div>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() => fillDemo('awais@example.com', 'emp123456')}
              >
                Use Employee
              </button>
            </div>
            <p className="demo-note">
              Note: This uses client-side demo authorization with json-server. Production apps should enforce authentication and roles on a backend server.
            </p>
          </div>
        </div>
      </div>
    </div>
  )
}

export default Login
