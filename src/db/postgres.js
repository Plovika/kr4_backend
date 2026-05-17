const { Sequelize, DataTypes } = require('sequelize');
const config = require('../config');

const pgUrl = config.databaseUrl || '';
const likelyLocal =
  /\blocalhost\b/.test(pgUrl) || /\b127\.0\.0\.1\b/.test(pgUrl) || /@postgres[:/]/i.test(pgUrl);

const sequelize = new Sequelize(config.databaseUrl, {
  dialect: 'postgres',
  logging: false,
  dialectOptions: likelyLocal
    ? {}
    : {
        ssl: {
          require: true,
          rejectUnauthorized: false,
        },
      },
});

const unixNow = () => Math.floor(Date.now() / 1000);

const CrmUser = sequelize.define(
  'CrmUser',
  {
    id: {
      type: DataTypes.INTEGER,
      primaryKey: true,
      autoIncrement: true,
    },
    first_name: { type: DataTypes.STRING(100), allowNull: false },
    last_name: { type: DataTypes.STRING(100), allowNull: false },
    age: { type: DataTypes.INTEGER, allowNull: false },
    created_at: { type: DataTypes.INTEGER, allowNull: false, defaultValue: unixNow },
    updated_at: { type: DataTypes.INTEGER, allowNull: false, defaultValue: unixNow },
  },
  {
    tableName: 'crm_users',
    timestamps: false,
  }
);

CrmUser.beforeCreate((inst) => {
  const t = unixNow();
  inst.created_at = t;
  inst.updated_at = t;
});

CrmUser.beforeUpdate((inst) => {
  inst.updated_at = unixNow();
});

function crmUserToJson(row) {
  if (!row) return null;
  const o = row.toJSON ? row.toJSON() : row;
  return {
    id: o.id,
    first_name: o.first_name,
    last_name: o.last_name,
    age: o.age,
    created_at: o.created_at,
    updated_at: o.updated_at,
  };
}

module.exports = {
  sequelize,
  CrmUser,
  crmUserToJson,
  unixNow,
};
