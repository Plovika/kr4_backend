const express = require('express');
const cors = require('cors');
const mongoose = require('mongoose');
const { createClient } = require('redis');
const config = require('./config');
const { sequelize } = require('./db/postgres');
const { connectMongo } = require('./db/mongo');
const crmUsersPg = require('./routes/crmUsersPg');
const crmUsersMongo = require('./routes/crmUsersMongo');
const { createRbacRouter } = require('./routes/rbac');

async function initRedis() {
  if (!config.enableRedis) {
    console.warn('Redis отключён (ENABLE_REDIS=false). Занятие 21: ответы без кэша.');
    return null;
  }
  const client = createClient({
    url: config.redisUrl,
    socket: {
      // Иначе при выключенном Redis node-redis бесконечно переподключается и спамит error.
      reconnectStrategy: () => false,
    },
  });
  client.on('error', (err) => console.error('Redis:', err.message));
  try {
    await client.connect();
    console.log('Redis подключён:', config.redisUrl);
    return client;
  } catch (e) {
    console.warn(
      'Redis недоступен — кэш отключён. Запустите Redis, задайте REDIS_URL или ENABLE_REDIS=false:',
      e.message
    );
    try {
      client.destroy();
    } catch (_) {
      /* */
    }
    return null;
  }
}

async function startServer() {
  const redisClient = await initRedis();

  await sequelize.sync();
  await connectMongo();

  const app = express();
  app.use(cors());
  app.use(express.json());

  app.get('/', (_req, res) => {
    res.json({
      message: 'Response from unified backend server',
      server: config.instanceId,
      port: config.port,
      docs: '/api/meta',
    });
  });

  app.get('/api/meta', (_req, res) => {
    res.json({
      practice19_postgres_users: '/api/pg/users — CRM (PostgreSQL + Sequelize)',
      practice20_mongo_users: '/api/mongo/users — CRM (MongoDB + Mongoose)',
      practice21_rbac: '/api/auth/* , /api/users (RBAC‑аккаунты, admin), /api/products + Redis‑кэш',
      hints: [
        'Практики 19–20 в методичке указывают путь /api/users; здесь добавлен префикс /pg или /mongo, чтобы не конфликтовать с RBAC из п.21.',
        'Поднимите Postgres, Mongo и Redis через docker compose (см. README).',
      ],
    });
  });

  app.use('/api/pg', crmUsersPg);
  app.use('/api/mongo', crmUsersMongo);

  const rbac = createRbacRouter(config, redisClient);
  await rbac._seedBootstrap();
  app.use('/api', rbac);

  await new Promise((resolve, reject) => {
    const srv = app.listen(config.port, config.host, resolve);
    srv.on('error', reject);
  });

  console.log(`HTTP ${config.host}:${config.port} (INSTANCE_ID=${config.instanceId})`);

  const shutdown = async () => {
    try {
      await redisClient?.quit().catch(() => {});
      await sequelize.close().catch(() => {});
      await mongoose.disconnect().catch(() => {});
      process.exit(0);
    } catch (_) {
      process.exit(1);
    }
  };
  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);

  return app;
}

module.exports = { startServer };
