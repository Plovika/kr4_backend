const port = Number(process.env.PORT || 3000);

function parseBool(v, def = false) {
  if (v === undefined) return def;
  return String(v).toLowerCase() === 'true' || v === '1';
}

module.exports = {
  port,
  host: process.env.HOST || '0.0.0.0',
  instanceId: process.env.INSTANCE_ID || 'single',

  databaseUrl:
    process.env.DATABASE_URL ||
    'postgres://app:app@localhost:5432/appdb',

  mongoUri: process.env.MONGO_URI || 'mongodb://localhost:27017/crm_demo',

  redisUrl: process.env.REDIS_URL || 'redis://127.0.0.1:6379',

  /** Если false — кэш и RBAC-слой работают без Redis (ответы только с сервера). */
  enableRedis: parseBool(process.env.ENABLE_REDIS, true),

  accessSecret: process.env.ACCESS_SECRET || 'access_dev_secret_change_me',
  refreshSecret: process.env.REFRESH_SECRET || 'refresh_dev_secret_change_me',
  accessExpiresIn: process.env.ACCESS_EXPIRES_IN || '15m',
  refreshExpiresIn: process.env.REFRESH_EXPIRES_IN || '7d',

  usersCacheTtlSec: Number(process.env.USERS_CACHE_TTL || 60),
  productsCacheTtlSec: Number(process.env.PRODUCTS_CACHE_TTL || 600),
};
