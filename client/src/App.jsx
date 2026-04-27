import { useEffect, useMemo, useRef, useState } from 'react'
import {
  fetchContacts,
  fetchConversationMessages,
  fetchConversations,
  fetchMyProfile,
  fetchRecipientPublicKey,
  getSocketUrl,
  loginUser,
  registerUser,
} from './api'
import {
  decryptMessage,
  encryptMessage,
  exportPublicKey,
  generateKeyPair,
  loadPrivateKey,
  savePrivateKey,
} from './crypto'

const OUTGOING_CACHE_KEY = 'p3-outgoing-cache'

function loadOutgoingCache() {
  try {
    return JSON.parse(localStorage.getItem(OUTGOING_CACHE_KEY) || '{}')
  } catch {
    return {}
  }
}

function saveOutgoingCache(cache) {
  localStorage.setItem(OUTGOING_CACHE_KEY, JSON.stringify(cache))
}

function formatTime(value) {
  return new Date(value).toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
  })
}

function mergeContacts(conversations, contacts) {
  const map = new Map()

  for (const conversation of conversations) {
    map.set(conversation.userId, {
      id: conversation.userId,
      username: conversation.username,
      online: conversation.online,
      lastMessageAt: conversation.lastMessageAt,
    })
  }

  for (const contact of contacts) {
    const existing = map.get(contact.id)
    map.set(contact.id, {
      id: contact.id,
      username: contact.username,
      online: contact.online,
      lastMessageAt: existing?.lastMessageAt || null,
    })
  }

  return Array.from(map.values()).sort((left, right) => {
    if (left.lastMessageAt && right.lastMessageAt) {
      return new Date(right.lastMessageAt) - new Date(left.lastMessageAt)
    }
    if (left.lastMessageAt) {
      return -1
    }
    if (right.lastMessageAt) {
      return 1
    }
    return left.username.localeCompare(right.username)
  })
}

export default function App() {
  const [mode, setMode] = useState('login')
  const [authForm, setAuthForm] = useState({ username: '', password: '' })
  const [authError, setAuthError] = useState('')
  const [authStatus, setAuthStatus] = useState('')
  const [token, setToken] = useState('')
  const [me, setMe] = useState(null)
  const [privateKey, setPrivateKey] = useState(null)
  const [contacts, setContacts] = useState([])
  const [conversations, setConversations] = useState([])
  const [selectedContactId, setSelectedContactId] = useState('')
  const [messagesByContact, setMessagesByContact] = useState({})
  const [contactSearch, setContactSearch] = useState('')
  const [draft, setDraft] = useState('')
  const [socketState, setSocketState] = useState('disconnected')
  const [chatError, setChatError] = useState('')
  const socketRef = useRef(null)
  const outgoingCacheRef = useRef(loadOutgoingCache())
  const contactsRef = useRef([])

  const selectedContact = useMemo(
    () => mergeContacts(conversations, contacts).find((contact) => contact.id === selectedContactId) || null,
    [contacts, conversations, selectedContactId]
  )

  const visibleContacts = useMemo(
    () => mergeContacts(conversations, contacts),
    [contacts, conversations]
  )

  const selectedMessages = selectedContactId ? messagesByContact[selectedContactId] || [] : []

  useEffect(() => {
    contactsRef.current = contacts
  }, [contacts])

  useEffect(() => {
    loadPrivateKey()
      .then((storedKey) => {
        setPrivateKey(storedKey)
      })
      .catch(() => {
        setPrivateKey(null)
      })
  }, [])

  useEffect(() => {
    if (!token) {
      return undefined
    }

    const socket = new WebSocket(getSocketUrl(token))
    socketRef.current = socket

    socket.addEventListener('open', () => {
      setSocketState('connected')
      setChatError('')
    })

    socket.addEventListener('close', () => {
      setSocketState('disconnected')
    })

    socket.addEventListener('message', async (event) => {
      const payload = JSON.parse(event.data)

      if (payload.type === 'session:ready') {
        return
      }

      if (payload.type === 'presence:update') {
        setContacts((current) =>
          current.map((contact) =>
            contact.id === payload.userId ? { ...contact, online: payload.online } : contact
          )
        )
        setConversations((current) =>
          current.map((conversation) =>
            conversation.userId === payload.userId
              ? { ...conversation, online: payload.online }
              : conversation
          )
        )
        return
      }

      if (payload.type === 'chat:ack') {
        const message = payload.message
        const pendingCacheKey = payload.clientMessageId ? `pending:${payload.clientMessageId}` : ''
        const plainText = pendingCacheKey ? outgoingCacheRef.current[pendingCacheKey] : ''

        if (plainText) {
          outgoingCacheRef.current[message.id] = plainText
          delete outgoingCacheRef.current[pendingCacheKey]
          saveOutgoingCache(outgoingCacheRef.current)
        }

        setMessagesByContact((current) => {
          const existing = current[message.to] || []
          const next = existing.map((item) =>
            item.localId === payload.clientMessageId
              ? {
                  ...item,
                  id: message.id,
                  deliveredAt: message.deliveredAt,
                }
              : item
          )
          return { ...current, [message.to]: next }
        })

        setConversations((current) => {
          const existing = current.find((entry) => entry.userId === message.to)
          if (existing) {
            return current.map((entry) =>
              entry.userId === message.to
                ? { ...entry, lastMessageAt: message.timestamp }
                : entry
            )
          }
          const peer = contactsRef.current.find((contact) => contact.id === message.to)
          if (!peer) {
            return current
          }
          return [
            {
              userId: peer.id,
              username: peer.username,
              online: peer.online,
              lastMessageAt: message.timestamp,
            },
            ...current,
          ]
        })
        return
      }

      if (payload.type === 'chat:message') {
        const message = payload.message
        const peerId = message.from
        let text = '[Unable to decrypt on this device]'

        if (privateKey) {
          try {
            text = await decryptMessage(message, privateKey)
          } catch {
            text = '[Unable to decrypt on this device]'
          }
        }

        setMessagesByContact((current) => ({
          ...current,
          [peerId]: [...(current[peerId] || []), { ...message, plaintext: text, direction: 'incoming' }],
        }))

        setConversations((current) => {
          const existing = current.find((entry) => entry.userId === peerId)
          if (existing) {
            return current.map((entry) =>
              entry.userId === peerId
                ? { ...entry, lastMessageAt: message.timestamp }
                : entry
            )
          }
          const peer = contactsRef.current.find((contact) => contact.id === peerId)
          if (!peer) {
            return current
          }
          return [
            {
              userId: peer.id,
              username: peer.username,
              online: peer.online,
              lastMessageAt: message.timestamp,
            },
            ...current,
          ]
        })
        return
      }

      if (payload.type === 'error') {
        setChatError(payload.error)
      }
    })

    return () => {
      socket.close()
    }
  }, [token, privateKey])

  useEffect(() => {
    if (!token) {
      return
    }

    fetchMyProfile(token)
      .then(setMe)
      .catch((error) => setAuthError(error.message))

    fetchConversations(token)
      .then((data) => setConversations(data.conversations))
      .catch((error) => setChatError(error.message))

    fetchContacts(token, '')
      .then((data) => setContacts(data.contacts))
      .catch((error) => setChatError(error.message))
  }, [token])

  useEffect(() => {
    if (!token) {
      return
    }

    const timeoutId = setTimeout(() => {
      fetchContacts(token, contactSearch)
        .then((data) => setContacts(data.contacts))
        .catch((error) => setChatError(error.message))
    }, 200)

    return () => clearTimeout(timeoutId)
  }, [contactSearch, token])

  useEffect(() => {
    if (!token || !selectedContactId) {
      return
    }

    fetchConversationMessages(token, selectedContactId)
      .then(async (data) => {
        const hydrated = await Promise.all(
          data.messages.map(async (message) => {
            if (message.from === me?.id) {
              return {
                ...message,
                plaintext:
                  outgoingCacheRef.current[message.id] ||
                  '[Encrypted copy unavailable on this device]',
                direction: 'outgoing',
              }
            }

            if (!privateKey) {
              return {
                ...message,
                plaintext: '[Unable to decrypt on this device]',
                direction: 'incoming',
              }
            }

            try {
              const plaintext = await decryptMessage(message, privateKey)
              return { ...message, plaintext, direction: 'incoming' }
            } catch {
              return {
                ...message,
                plaintext: '[Unable to decrypt on this device]',
                direction: 'incoming',
              }
            }
          })
        )

        setMessagesByContact((current) => ({
          ...current,
          [selectedContactId]: hydrated,
        }))
      })
      .catch((error) => setChatError(error.message))
  }, [token, selectedContactId, privateKey, me])

  async function handleRegister(event) {
    event.preventDefault()
    setAuthError('')
    setAuthStatus('Creating account and generating key pair...')

    try {
      const keyPair = await generateKeyPair()
      const publicKey = await exportPublicKey(keyPair.publicKey)
      await savePrivateKey(keyPair.privateKey)
      setPrivateKey(keyPair.privateKey)
      await registerUser({
        username: authForm.username,
        password: authForm.password,
        publicKey,
      })
      setAuthStatus('Registration complete. You can login now.')
      setMode('login')
    } catch (error) {
      setAuthError(error.message)
      setAuthStatus('')
    }
  }

  async function handleLogin(event) {
    event.preventDefault()
    setAuthError('')
    setAuthStatus('Signing in...')

    try {
      const data = await loginUser(authForm)
      setToken(data.token)
      setAuthStatus('Connected.')
    } catch (error) {
      setAuthError(error.message)
      setAuthStatus('')
    }
  }

  async function handleSendMessage(event) {
    event.preventDefault()
    setChatError('')

    if (!selectedContactId || !draft.trim()) {
      return
    }

    if (!me?.id) {
      setChatError('Still loading your profile')
      return
    }

    if (!socketRef.current || socketRef.current.readyState !== WebSocket.OPEN) {
      setChatError('WebSocket is not connected')
      return
    }

    try {
      const keyResponse = await fetchRecipientPublicKey(token, selectedContactId)
      const encrypted = await encryptMessage(draft.trim(), keyResponse.publicKey)
      const optimisticTimestamp = new Date().toISOString()
      const clientMessageId = `local-${Date.now()}-${Math.random().toString(16).slice(2)}`
      outgoingCacheRef.current[`pending:${clientMessageId}`] = draft.trim()
      saveOutgoingCache(outgoingCacheRef.current)

      setMessagesByContact((current) => ({
        ...current,
        [selectedContactId]: [
          ...(current[selectedContactId] || []),
          {
            localId: clientMessageId,
            from: me.id,
            to: selectedContactId,
            timestamp: optimisticTimestamp,
            plaintext: draft.trim(),
            direction: 'outgoing',
            deliveredAt: null,
          },
        ],
      }))

      socketRef.current.send(
        JSON.stringify({
          type: 'chat:send',
          clientMessageId,
          to: selectedContactId,
          ...encrypted,
        })
      )

      setDraft('')
    } catch (error) {
      setChatError(error.message)
    }
  }

  function logout() {
    if (socketRef.current) {
      socketRef.current.close()
    }
    setToken('')
    setMe(null)
    setConversations([])
    setContacts([])
    setMessagesByContact({})
    setSelectedContactId('')
    setDraft('')
    setSocketState('disconnected')
    setAuthStatus('')
    setChatError('')
  }

  if (!token) {
    return (
      <div className="auth-shell">
        <form className="auth-panel" onSubmit={mode === 'login' ? handleLogin : handleRegister}>
          <div>
            <p className="eyebrow">P3 Secure Chat</p>
            <h1>{mode === 'login' ? 'Welcome back' : 'Create your account'}</h1>
            <p className="subtle">
              {mode === 'login'
                ? 'Sign in with the account registered through P1.'
                : 'Registration creates your browser-side private key before sending your public key to P1.'}
            </p>
          </div>

          <label>
            Username
            <input
              value={authForm.username}
              onChange={(event) =>
                setAuthForm((current) => ({ ...current, username: event.target.value }))
              }
              required
            />
          </label>

          <label>
            Password
            <input
              type="password"
              value={authForm.password}
              onChange={(event) =>
                setAuthForm((current) => ({ ...current, password: event.target.value }))
              }
              required
            />
          </label>

          <button type="submit">{mode === 'login' ? 'Login' : 'Register'}</button>

          {authStatus ? <p className="status">{authStatus}</p> : null}
          {authError ? <p className="error">{authError}</p> : null}

          <button
            type="button"
            className="ghost-button"
            onClick={() => {
              setMode((current) => (current === 'login' ? 'register' : 'login'))
              setAuthError('')
              setAuthStatus('')
            }}
          >
            {mode === 'login' ? 'Need an account?' : 'Already registered?'}
          </button>
        </form>
      </div>
    )
  }

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="sidebar-header">
          <div>
            <p className="eyebrow">Logged in</p>
            <h2>{me?.username || 'Loading...'}</h2>
          </div>
          <button className="ghost-button" onClick={logout}>
            Logout
          </button>
        </div>

        <div className="sidebar-card">
          <div className="socket-row">
            <span>Chat server</span>
            <span className={`socket-pill ${socketState}`}>{socketState}</span>
          </div>
          <p className="hint">
            {privateKey
              ? 'Private key loaded for this browser.'
              : 'Private key missing here, so incoming messages may not decrypt.'}
          </p>
        </div>

        <div className="sidebar-card">
          <label className="search-label">
            Contacts
            <input
              placeholder="Search usernames"
              value={contactSearch}
              onChange={(event) => setContactSearch(event.target.value)}
            />
          </label>
        </div>

        <div className="contact-list">
          {visibleContacts.map((contact) => (
            <button
              key={contact.id}
              className={`contact-row ${selectedContactId === contact.id ? 'active' : ''}`}
              onClick={() => setSelectedContactId(contact.id)}
            >
              <div>
                <strong>{contact.username}</strong>
                <p>{contact.lastMessageAt ? formatTime(contact.lastMessageAt) : 'No messages yet'}</p>
              </div>
              <span className={`presence-dot ${contact.online ? 'online' : 'offline'}`} />
            </button>
          ))}
        </div>
      </aside>

      <main className="chat-panel">
        {selectedContact ? (
          <>
            <header className="chat-header">
              <div>
                <h3>{selectedContact.username}</h3>
                <p>{selectedContact.online ? 'Online' : 'Offline'}</p>
              </div>
            </header>

            <section className="message-list">
              {selectedMessages.length ? (
                selectedMessages.map((message) => (
                  <article
                    key={message.id || message.localId}
                    className={`message-bubble ${message.direction}`}
                  >
                    <p>{message.plaintext}</p>
                    <span>{formatTime(message.timestamp)}</span>
                  </article>
                ))
              ) : (
                <div className="empty-state">No messages yet. Say hello.</div>
              )}
            </section>

            <form className="composer" onSubmit={handleSendMessage}>
              <input
                placeholder="Write an encrypted message"
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
              />
              <button type="submit">Send</button>
            </form>
          </>
        ) : (
          <div className="empty-chat">
            <h3>Select a contact</h3>
            <p>Your encrypted conversations will show up here.</p>
          </div>
        )}

        {chatError ? <p className="error chat-error">{chatError}</p> : null}
      </main>
    </div>
  )
}
