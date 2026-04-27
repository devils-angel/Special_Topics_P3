function toBase64(buffer) {
  return btoa(String.fromCharCode(...new Uint8Array(buffer)))
}

function fromBase64(b64) {
  return Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))
}

export async function generateKeyPair() {
  return crypto.subtle.generateKey(
    {
      name: 'RSA-OAEP',
      modulusLength: 2048,
      publicExponent: new Uint8Array([1, 0, 1]),
      hash: 'SHA-256',
    },
    true,
    ['encrypt', 'decrypt']
  )
}

export async function exportPublicKey(publicKey) {
  const buffer = await crypto.subtle.exportKey('spki', publicKey)
  return toBase64(buffer)
}

export async function importPublicKey(base64) {
  return crypto.subtle.importKey(
    'spki',
    fromBase64(base64),
    { name: 'RSA-OAEP', hash: 'SHA-256' },
    true,
    ['encrypt']
  )
}

export async function encryptMessage(plaintext, recipientPublicKeyBase64) {
  const recipientKey = await importPublicKey(recipientPublicKeyBase64)
  const aesKey = await crypto.subtle.generateKey(
    { name: 'AES-GCM', length: 256 },
    true,
    ['encrypt', 'decrypt']
  )
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const ciphertext = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    aesKey,
    new TextEncoder().encode(plaintext)
  )
  const rawAes = await crypto.subtle.exportKey('raw', aesKey)
  const encryptedKey = await crypto.subtle.encrypt(
    { name: 'RSA-OAEP' },
    recipientKey,
    rawAes
  )

  return {
    ciphertext: toBase64(ciphertext),
    encryptedKey: toBase64(encryptedKey),
    iv: toBase64(iv),
  }
}

export async function decryptMessage({ ciphertext, encryptedKey, iv }, privateKey) {
  const rawAes = await crypto.subtle.decrypt(
    { name: 'RSA-OAEP' },
    privateKey,
    fromBase64(encryptedKey)
  )

  const aesKey = await crypto.subtle.importKey(
    'raw',
    rawAes,
    { name: 'AES-GCM' },
    false,
    ['decrypt']
  )

  const plaintext = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: fromBase64(iv) },
    aesKey,
    fromBase64(ciphertext)
  )

  return new TextDecoder().decode(plaintext)
}

function openDB() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('e2ee-keys', 1)

    request.onupgradeneeded = (event) => {
      event.target.result.createObjectStore('keys')
    }
    request.onsuccess = (event) => resolve(event.target.result)
    request.onerror = () => reject(request.error)
  })
}

export async function savePrivateKey(privateKey) {
  const db = await openDB()
  return new Promise((resolve, reject) => {
    const tx = db.transaction('keys', 'readwrite')
    tx.objectStore('keys').put(privateKey, 'privateKey')
    tx.oncomplete = resolve
    tx.onerror = () => reject(tx.error)
  })
}

export async function loadPrivateKey() {
  const db = await openDB()
  return new Promise((resolve, reject) => {
    const tx = db.transaction('keys', 'readonly')
    const request = tx.objectStore('keys').get('privateKey')
    request.onsuccess = () => resolve(request.result || null)
    request.onerror = () => reject(request.error)
  })
}
