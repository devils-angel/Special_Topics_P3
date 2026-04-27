'use strict';

const express = require('express');
const { Op } = require('sequelize');
const UserDirectory = require('../models/UserDirectory');
const presence = require('../services/presence');

const router = express.Router();

router.get('/', async (req, res) => {
  try {
    const query = (req.query.q || '').trim();

    const where = {
      id: { [Op.ne]: req.user.sub },
    };

    if (query) {
      where.username = {
        [Op.iLike]: `%${query}%`,
      };
    }

    const users = await UserDirectory.findAll({
      where,
      attributes: ['id', 'username'],
      order: [['username', 'ASC']],
      limit: 20,
    });

    return res.json({
      contacts: users.map((user) => ({
        id: user.id,
        username: user.username,
        online: presence.isOnline(user.id),
      })),
    });
  } catch (error) {
    console.error('[contacts]', error);
    return res.status(500).json({ error: 'Failed to fetch contacts' });
  }
});

module.exports = router;
