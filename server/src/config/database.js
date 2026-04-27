'use strict';

const { Sequelize } = require('sequelize');

const sequelize = new Sequelize(
  process.env.P3_DB_NAME || 'chat_db',
  process.env.P3_DB_USER || 'postgres',
  process.env.P3_DB_PASSWORD || '',
  {
    host: process.env.P3_DB_HOST || 'localhost',
    port: parseInt(process.env.P3_DB_PORT || '5432', 10),
    dialect: 'postgres',
    logging: process.env.NODE_ENV === 'development' ? console.log : false,
  }
);

module.exports = sequelize;
