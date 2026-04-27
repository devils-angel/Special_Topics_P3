'use strict';

const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

const UserDirectory = sequelize.define(
  'UserDirectory',
  {
    id: {
      type: DataTypes.UUID,
      primaryKey: true,
    },
    username: {
      type: DataTypes.STRING(64),
      allowNull: false,
    },
    publicKey: {
      type: DataTypes.TEXT,
      allowNull: false,
      field: 'public_key',
    },
    role: {
      type: DataTypes.STRING(16),
      allowNull: false,
    },
  },
  {
    tableName: 'users',
    underscored: true,
    timestamps: true,
  }
);

module.exports = UserDirectory;
