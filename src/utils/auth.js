export const USERS_API_URL = 'http://localhost:8000/users'
export const SESSION_STORAGE_KEY = 'leave-app-auth-session'

export const isHrUser = (user) => user?.role === 'hr'

export const hashPassword = async (password) => {
  const encoder = new TextEncoder()
  const data = encoder.encode(password)
  const hashBuffer = await window.crypto.subtle.digest('SHA-256', data)
  const hashArray = Array.from(new Uint8Array(hashBuffer))
  return hashArray.map((byte) => byte.toString(16).padStart(2, '0')).join('')
}

export const sanitizeUser = (user) => ({
  id: user.id,
  name: user.name,
  email: user.email,
  role: user.role === 'hr' ? 'hr' : 'employee',
})

export const saveSession = (user, rememberMe) => {
  const safeUser = sanitizeUser(user)
  const serialized = JSON.stringify(safeUser)
  try {
    if (rememberMe) {
      window.localStorage.setItem(SESSION_STORAGE_KEY, serialized)
      window.sessionStorage.removeItem(SESSION_STORAGE_KEY)
    } else {
      window.sessionStorage.setItem(SESSION_STORAGE_KEY, serialized)
      window.localStorage.removeItem(SESSION_STORAGE_KEY)
    }
  } catch {
    // Ignore storage access errors
  }
  return safeUser
}

export const loadSession = () => {
  try {
    const raw =
      window.sessionStorage.getItem(SESSION_STORAGE_KEY) ||
      window.localStorage.getItem(SESSION_STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw)
    if (!parsed || !parsed.email || !parsed.role) return null
    return sanitizeUser(parsed)
  } catch {
    return null
  }
}

export const clearSession = () => {
  try {
    window.sessionStorage.removeItem(SESSION_STORAGE_KEY)
    window.localStorage.removeItem(SESSION_STORAGE_KEY)
  } catch {
    // Ignore storage access errors
  }
}
