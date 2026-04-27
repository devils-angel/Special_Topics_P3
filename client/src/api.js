const AUTH_API_URL = import.meta.env.VITE_AUTH_API_URL || 'http://localhost:3001'
const CHAT_API_URL = import.meta.env.VITE_CHAT_API_URL || 'http://localhost:3002'

async function request(url, options = {}) {
  const response = await fetch(url, options)
  const data = await response.json().catch(() => ({}))

  if (!response.ok) {
    throw new Error(data.error || 'Request failed')
  }

  return data
}

export async function registerUser({ username, password, publicKey }) {
  return request(`${AUTH_API_URL}/api/auth/register`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ username, password, publicKey }),
  })
}

export async function loginUser({ username, password }) {
  return request(`${AUTH_API_URL}/api/auth/login`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ username, password }),
  })
}

export async function fetchMyProfile(token) {
  return request(`${CHAT_API_URL}/api/me`, {
    headers: {
      Authorization: `Bearer ${token}`,
    },
  })
}

export async function fetchContacts(token, query = '') {
  const params = new URLSearchParams()
  if (query.trim()) {
    params.set('q', query.trim())
  }

  return request(`${CHAT_API_URL}/api/contacts?${params.toString()}`, {
    headers: {
      Authorization: `Bearer ${token}`,
    },
  })
}

export async function fetchConversations(token) {
  return request(`${CHAT_API_URL}/api/conversations`, {
    headers: {
      Authorization: `Bearer ${token}`,
    },
  })
}

export async function fetchConversationMessages(token, userId) {
  return request(`${CHAT_API_URL}/api/conversations/${userId}/messages`, {
    headers: {
      Authorization: `Bearer ${token}`,
    },
  })
}

export async function fetchRecipientPublicKey(token, userId) {
  return request(`${AUTH_API_URL}/api/users/${userId}/pubkey`, {
    headers: {
      Authorization: `Bearer ${token}`,
    },
  })
}

export function getSocketUrl(token) {
  const base = import.meta.env.VITE_WS_URL || 'ws://localhost:3002'
  return `${base}/ws?token=${encodeURIComponent(token)}`
}
