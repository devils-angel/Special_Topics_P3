'use strict';

require('dotenv').config();

const http = require('http');
const app = require('./app');
const sequelize = require('./config/database');
require('./models/Message');
require('./models/UserDirectory');
const { setupWebSocketServer } = require('./services/wsServer');

const PORT = parseInt(process.env.P3_SERVER_PORT || '3002', 10);

const start = async () => {
  try {
    await sequelize.authenticate();
    console.log('[P3] database connected');

    await sequelize.sync();
    console.log('[P3] schema ready');

    const server = http.createServer(app);
    setupWebSocketServer(server);

    server.listen(PORT, () => {
      console.log(`[P3] server listening on :${PORT}`);
    });
  } catch (error) {
    console.error('[P3] startup failed', error);
    process.exit(1);
  }
};

start();
