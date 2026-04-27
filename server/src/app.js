'use strict';

require('dotenv').config();

const express = require('express');
const cors = require('cors');
const { verifyJWT } = require('./middleware/auth');

const app = express();

app.use(
  cors({
    origin: process.env.P3_CLIENT_ORIGIN || 'http://localhost:5174',
  })
);
app.use(express.json({ limit: '128kb' }));

app.get('/health', (_req, res) => {
  res.json({ status: 'ok' });
});

app.get('/api/me', verifyJWT, (req, res) => {
  res.json({
    id: req.user.sub,
    username: req.user.username,
    role: req.user.role,
  });
});

app.use('/api/contacts', verifyJWT, require('./routes/contacts'));
app.use('/api/conversations', verifyJWT, require('./routes/conversations'));

app.use((error, _req, res, _next) => {
  console.error('[server error]', error);
  res.status(500).json({ error: 'Internal server error' });
});

module.exports = app;
