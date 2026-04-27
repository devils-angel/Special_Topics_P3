'use strict';

const express = require('express');
const { Op } = require('sequelize');
const Message = require('../models/Message');
const UserDirectory = require('../models/UserDirectory');
const presence = require('../services/presence');

const router = express.Router();

router.get('/', async (req, res) => {
  try {
    const userId = req.user.sub;

    const messages = await Message.findAll({
      where: {
        [Op.or]: [{ from: userId }, { to: userId }],
      },
      order: [['timestamp', 'DESC']],
    });

    const latestByPeer = new Map();

    for (const message of messages) {
      const peerId = message.from === userId ? message.to : message.from;
      if (!latestByPeer.has(peerId)) {
        latestByPeer.set(peerId, message);
      }
    }

    const peerIds = Array.from(latestByPeer.keys());
    const users = peerIds.length
      ? await UserDirectory.findAll({
          where: { id: peerIds },
          attributes: ['id', 'username'],
        })
      : [];

    const userMap = new Map(users.map((user) => [user.id, user]));

    const conversations = peerIds
      .map((peerId) => {
        const latestMessage = latestByPeer.get(peerId);
        const peer = userMap.get(peerId);

        if (!peer) {
          return null;
        }

        return {
          userId: peer.id,
          username: peer.username,
          online: presence.isOnline(peer.id),
          lastMessageAt: latestMessage.timestamp,
          lastMessageDirection: latestMessage.from === userId ? 'outgoing' : 'incoming',
        };
      })
      .filter(Boolean);

    return res.json({ conversations });
  } catch (error) {
    console.error('[conversations]', error);
    return res.status(500).json({ error: 'Failed to fetch conversations' });
  }
});

router.get('/:userId/messages', async (req, res) => {
  try {
    const currentUserId = req.user.sub;
    const peerId = req.params.userId;

    const messages = await Message.findAll({
      where: {
        [Op.or]: [
          { from: currentUserId, to: peerId },
          { from: peerId, to: currentUserId },
        ],
      },
      order: [['timestamp', 'ASC']],
    });

    return res.json({
      messages: messages.map((message) => ({
        id: message.id,
        from: message.from,
        to: message.to,
        ciphertext: message.ciphertext,
        encryptedKey: message.encryptedKey,
        iv: message.iv,
        timestamp: message.timestamp,
        deliveredAt: message.deliveredAt,
      })),
    });
  } catch (error) {
    console.error('[conversation messages]', error);
    return res.status(500).json({ error: 'Failed to fetch messages' });
  }
});

module.exports = router;
