'use strict';

const { WebSocketServer } = require('ws');
const { URL } = require('url');
const { Op } = require('sequelize');
const Message = require('../models/Message');
const UserDirectory = require('../models/UserDirectory');
const presence = require('./presence');
const { verifySocketToken } = require('../middleware/auth');

const sendJson = (socket, payload) => {
  if (socket.readyState === 1) {
    socket.send(JSON.stringify(payload));
  }
};

const serializeMessage = (message) => ({
  id: message.id,
  from: message.from,
  to: message.to,
  ciphertext: message.ciphertext,
  encryptedKey: message.encryptedKey,
  iv: message.iv,
  timestamp: message.timestamp,
  deliveredAt: message.deliveredAt,
});

const deliverPendingMessages = async (userId) => {
  const sockets = presence.getSockets(userId);
  if (!sockets.length) {
    return;
  }

  const pendingMessages = await Message.findAll({
    where: {
      to: userId,
      deliveredAt: null,
    },
    order: [['timestamp', 'ASC']],
  });

  if (!pendingMessages.length) {
    return;
  }

  const deliveredAt = new Date();
  await Message.update(
    { deliveredAt },
    { where: { id: { [Op.in]: pendingMessages.map((message) => message.id) } } }
  );

  for (const message of pendingMessages) {
    message.deliveredAt = deliveredAt;
  }

  for (const socket of sockets) {
    for (const message of pendingMessages) {
      sendJson(socket, {
        type: 'chat:message',
        message: serializeMessage(message),
      });
    }
  }
};

const setupWebSocketServer = (server) => {
  const wss = new WebSocketServer({ server, path: '/ws' });

  wss.on('connection', async (socket, request) => {
    try {
      const parsedUrl = new URL(request.url, 'http://localhost');
      const token = parsedUrl.searchParams.get('token');
      const user = verifySocketToken(token);
      const userId = user.sub;

      presence.add(userId, socket);
      socket.user = user;

      sendJson(socket, {
        type: 'session:ready',
        user: {
          id: user.sub,
          username: user.username,
          role: user.role,
        },
      });

      presence.broadcast(
        {
          type: 'presence:update',
          userId,
          online: true,
        },
        userId
      );

      await deliverPendingMessages(userId);

      socket.on('message', async (rawPayload) => {
        try {
          const payload = JSON.parse(rawPayload.toString());

          if (payload.type !== 'chat:send') {
            sendJson(socket, { type: 'error', error: 'Unsupported message type' });
            return;
          }

          const { to, ciphertext, encryptedKey, iv, clientMessageId } = payload;

          if (!to || !ciphertext || !encryptedKey || !iv) {
            sendJson(socket, { type: 'error', error: 'Missing encrypted message fields' });
            return;
          }

          const recipient = await UserDirectory.findByPk(to, {
            attributes: ['id'],
          });

          if (!recipient) {
            sendJson(socket, { type: 'error', error: 'Recipient not found' });
            return;
          }

          const message = await Message.create({
            from: userId,
            to,
            ciphertext,
            encryptedKey,
            iv,
            timestamp: new Date(),
            deliveredAt: presence.isOnline(to) ? new Date() : null,
          });

          sendJson(socket, {
            type: 'chat:ack',
            clientMessageId,
            message: serializeMessage(message),
          });

          const recipientSockets = presence.getSockets(to);
          for (const recipientSocket of recipientSockets) {
            sendJson(recipientSocket, {
              type: 'chat:message',
              message: serializeMessage(message),
            });
          }
        } catch (error) {
          console.error('[ws message]', error);
          sendJson(socket, { type: 'error', error: 'Failed to process message' });
        }
      });

      socket.on('close', () => {
        presence.remove(userId, socket);
        if (!presence.isOnline(userId)) {
          presence.broadcast({
            type: 'presence:update',
            userId,
            online: false,
          });
        }
      });
    } catch (error) {
      sendJson(socket, { type: 'error', error: 'Unauthorized WebSocket connection' });
      socket.close();
    }
  });

  return wss;
};

module.exports = {
  setupWebSocketServer,
};
