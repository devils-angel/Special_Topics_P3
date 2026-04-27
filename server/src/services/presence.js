'use strict';

class PresenceStore {
  constructor() {
    this.connections = new Map();
  }

  add(userId, socket) {
    const sockets = this.connections.get(userId) || new Set();
    sockets.add(socket);
    this.connections.set(userId, sockets);
  }

  remove(userId, socket) {
    const sockets = this.connections.get(userId);
    if (!sockets) {
      return;
    }

    sockets.delete(socket);
    if (sockets.size === 0) {
      this.connections.delete(userId);
    }
  }

  isOnline(userId) {
    return this.connections.has(userId);
  }

  getSockets(userId) {
    return Array.from(this.connections.get(userId) || []);
  }

  broadcast(payload, exceptUserId = null) {
    const encoded = JSON.stringify(payload);

    for (const [userId, sockets] of this.connections.entries()) {
      if (exceptUserId && userId === exceptUserId) {
        continue;
      }

      for (const socket of sockets) {
        if (socket.readyState === 1) {
          socket.send(encoded);
        }
      }
    }
  }
}

module.exports = new PresenceStore();
