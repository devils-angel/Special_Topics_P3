'use strict';

const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

const Message = sequelize.define(
  'Message',
  {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    from: {
      type: DataTypes.UUID,
      allowNull: false,
      field: 'from_user_id',
    },
    to: {
      type: DataTypes.UUID,
      allowNull: false,
      field: 'to_user_id',
    },
    ciphertext: {
      type: DataTypes.TEXT,
      allowNull: false,
    },
    encryptedKey: {
      type: DataTypes.TEXT,
      allowNull: false,
      field: 'encrypted_key',
    },
    iv: {
      type: DataTypes.STRING(128),
      allowNull: false,
    },
    timestamp: {
      type: DataTypes.DATE,
      allowNull: false,
      defaultValue: DataTypes.NOW,
    },
    deliveredAt: {
      type: DataTypes.DATE,
      allowNull: true,
      field: 'delivered_at',
      defaultValue: null,
    },
  },
  {
    tableName: 'messages',
    underscored: true,
    timestamps: false,
    indexes: [
      { fields: ['from_user_id'] },
      { fields: ['to_user_id'] },
      { fields: ['timestamp'] },
      { fields: ['delivered_at'] },
    ],
  }
);

module.exports = Message;
