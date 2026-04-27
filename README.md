# P3 - Chat + WebSocket

This folder contains the `P3` deliverable only. It does not modify `P1` or `special-topics-project` so your teammates' contributions remain separate.

## What P3 includes

- Express chat server with WebSocket support
- `Message` model for encrypted message storage
- JWT verification on WebSocket connect
- Online/offline presence
- Offline message delivery on reconnect
- React UI for register, login, contacts, conversations, and chat
- P2 crypto functions copied into the P3 client so the send/receive flow works without editing P2

## Project layout

- `server/` - Express + WebSocket backend
- `client/` - React + Vite frontend

## Important integration assumptions

P3 is designed to sit on top of the contracts already created in P1 and P2:

- P1 runs separately and exposes:
  - `POST /api/auth/register`
  - `POST /api/auth/login`
  - `GET /api/users/:id/pubkey`
- P1 and P3 use the same Postgres database and JWT secret
- P2 crypto signatures are preserved in `client/src/crypto.js`

## Setup

1. Copy `.env.example` values into:
   - `server/.env`
   - `client/.env`
2. Make sure P1 is running first.
3. Install dependencies:
   - `npm --prefix server install`
   - `npm --prefix client install`
4. Run the two P3 apps in separate terminals:
   - `npm --prefix server run dev`
   - `npm --prefix client run dev`

Default ports:

- P1 auth server: `3001`
- P3 chat server: `3002`
- P3 React client: `5174`

## Smoke test with two users

1. Start P1.
2. Start P3 server and client.
3. Open two browser windows.
4. Register `user_a` in one window and `user_b` in the other.
5. Login as both users.
6. Search for the other username in the contacts panel.
7. Send a message from `user_a` to `user_b`.
8. Confirm `user_b` sees decrypted plaintext.
9. Close `user_b`, send another message from `user_a`, then log `user_b` back in and confirm offline delivery.

## Notes

- The database stores ciphertext, encrypted AES key, and IV only.
- For the sender's own chat view, plaintext is cached locally in the browser because the P2 flow encrypts only for the recipient.
- If a user logs in on a device without the saved private key, incoming encrypted messages cannot be decrypted on that device.
