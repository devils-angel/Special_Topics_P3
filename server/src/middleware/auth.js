'use strict';

const jwt = require('jsonwebtoken');

const getTokenFromRequest = (req) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return null;
  }

  return authHeader.slice(7);
};

const verifyJWT = (req, res, next) => {
  const token = getTokenFromRequest(req);
  if (!token) {
    return res.status(401).json({ error: 'Missing or malformed Authorization header' });
  }

  try {
    req.user = jwt.verify(token, process.env.P3_JWT_SECRET);
    return next();
  } catch (error) {
    const message = error.name === 'TokenExpiredError' ? 'Token expired' : 'Invalid token';
    return res.status(401).json({ error: message });
  }
};

const verifySocketToken = (token) => {
  if (!token) {
    throw new Error('Missing token');
  }

  return jwt.verify(token, process.env.P3_JWT_SECRET);
};

module.exports = {
  getTokenFromRequest,
  verifyJWT,
  verifySocketToken,
};
