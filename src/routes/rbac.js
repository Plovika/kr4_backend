const { promisify } = require('util');
const bcrypt = require('bcryptjs');

const hashPassword = promisify(bcrypt.hash);
const comparePassword = promisify(bcrypt.compare);
const jwt = require('jsonwebtoken');
const express = require('express');

function createRbacRouter(config, redisClient) {
  const app = express.Router();

  /** @type {Array<{ id: string; username: string; passwordHash: string; role: string; blocked: boolean}>} */
  const users = [];
  /** @type {Array<{ id: string; name: string; price: number; description: string}>} */
  const products = [];
  const refreshTokens = new Set();

  const redis = redisClient;
  const ttlUsers = config.usersCacheTtlSec;
  const ttlProducts = config.productsCacheTtlSec;

  function generateAccessToken(user) {
    return jwt.sign({ sub: user.id, username: user.username, role: user.role }, config.accessSecret, {
      expiresIn: config.accessExpiresIn,
    });
  }

  function generateRefreshToken(user) {
    return jwt.sign({ sub: user.id, username: user.username, role: user.role }, config.refreshSecret, {
      expiresIn: config.refreshExpiresIn,
    });
  }

  async function cacheGet(key) {
    if (!redis || !(redis.isOpen || redis.isReady)) return null;
    const raw = await redis.get(key);
    return raw ? JSON.parse(raw) : null;
  }

  async function cacheSet(key, data, ttlSec) {
    if (!redis || !(redis.isOpen || redis.isReady)) return;
    await redis.set(key, JSON.stringify(data), { EX: ttlSec });
  }

  async function invalidateUsersCache(userId = null) {
    if (!redis || !(redis.isOpen || redis.isReady)) return;
    try {
      await redis.del('users:all');
      if (userId) await redis.del(`users:${userId}`);
    } catch (_) {
      /* ignore */
    }
  }

  async function invalidateProductsCache(productId = null) {
    if (!redis || !(redis.isOpen || redis.isReady)) return;
    try {
      await redis.del('products:all');
      if (productId) await redis.del(`products:${productId}`);
    } catch (_) {
      /* ignore */
    }
  }

  function authMiddleware(req, res, next) {
    const header = req.headers.authorization || '';
    const [scheme, token] = header.split(' ');
    if (scheme !== 'Bearer' || !token) {
      return res.status(401).json({ error: 'Missing or invalid Authorization header' });
    }
    try {
      const payload = jwt.verify(token, config.accessSecret);
      const user = users.find((u) => String(u.id) === String(payload.sub));
      if (!user || user.blocked) {
        return res.status(401).json({ error: 'User not found or blocked' });
      }
      req.user = payload;
      return next();
    } catch (_) {
      return res.status(401).json({ error: 'Invalid or expired token' });
    }
  }

  function roleMiddleware(allowedRoles) {
    return (req, res, next) => {
      if (!req.user || !allowedRoles.includes(req.user.role)) {
        return res.status(403).json({ error: 'Forbidden' });
      }
      return next();
    };
  }

  function cacheMiddleware(keyBuilder, ttl) {
    return async (req, res, next) => {
      if (!redis || !(redis.isOpen || redis.isReady)) return next();
      try {
        const key = typeof keyBuilder === 'function' ? keyBuilder(req) : keyBuilder;
        const cached = await cacheGet(key);
        if (cached) {
          return res.json({ source: 'cache', data: cached });
        }
        req.cacheKey = key;
        req.cacheTTL = ttl;
        return next();
      } catch (err) {
        console.error('Cache read error:', err);
        return next();
      }
    };
  }

  // --------- AUTH ----------
  app.post('/auth/register', async (req, res) => {
    const { username, password, role } = req.body || {};
    if (!username || !password) {
      return res.status(400).json({ error: 'username and password are required' });
    }
    if (users.some((u) => u.username === username)) {
      return res.status(409).json({ error: 'username already exists' });
    }
    const passwordHash = await hashPassword(password, 10);
    const user = {
      id: String(users.length + 1),
      username,
      passwordHash,
      role: role || 'user',
      blocked: false,
    };
    users.push(user);
    await invalidateUsersCache();
    return res.status(201).json({
      id: user.id,
      username: user.username,
      role: user.role,
      blocked: user.blocked,
    });
  });

  app.post('/auth/login', async (req, res) => {
    const { username, password } = req.body || {};
    if (!username || !password) {
      return res.status(400).json({ error: 'username and password are required' });
    }
    const user = users.find((u) => u.username === username);
    if (!user || user.blocked) {
      return res.status(401).json({ error: 'Invalid credentials or user is blocked' });
    }
    const ok = await comparePassword(password, user.passwordHash);
    if (!ok) return res.status(401).json({ error: 'Invalid credentials' });
    const accessToken = generateAccessToken(user);
    const refreshToken = generateRefreshToken(user);
    refreshTokens.add(refreshToken);
    return res.json({ accessToken, refreshToken });
  });

  app.post('/auth/refresh', async (req, res) => {
    const { refreshToken } = req.body || {};
    if (!refreshToken) return res.status(400).json({ error: 'refreshToken is required' });
    if (!refreshTokens.has(refreshToken)) {
      return res.status(401).json({ error: 'Invalid refresh token' });
    }
    try {
      const payload = jwt.verify(refreshToken, config.refreshSecret);
      const user = users.find((u) => String(u.id) === String(payload.sub));
      if (!user || user.blocked) {
        return res.status(401).json({ error: 'User not found or blocked' });
      }
      refreshTokens.delete(refreshToken);
      const newAccess = generateAccessToken(user);
      const newRefresh = generateRefreshToken(user);
      refreshTokens.add(newRefresh);
      return res.json({ accessToken: newAccess, refreshToken: newRefresh });
    } catch (_) {
      return res.status(401).json({ error: 'Invalid or expired refresh token' });
    }
  });

  app.get('/auth/me', authMiddleware, roleMiddleware(['user', 'seller', 'admin']), (req, res) => {
    const user = users.find((u) => String(u.id) === String(req.user.sub));
    return res.json({
      id: user.id,
      username: user.username,
      role: user.role,
      blocked: user.blocked,
    });
  });

  // --------- USERS (admin, cache) ----------
  app.get('/users', authMiddleware, roleMiddleware(['admin']), cacheMiddleware(() => 'users:all', ttlUsers), async (req, res) => {
    const data = users.map((u) => ({
      id: u.id,
      username: u.username,
      role: u.role,
      blocked: u.blocked,
    }));
    if (req.cacheKey) await cacheSet(req.cacheKey, data, req.cacheTTL);
    return res.json({ source: 'server', data });
  });

  app.get('/users/:id', authMiddleware, roleMiddleware(['admin']), cacheMiddleware((r) => `users:${r.params.id}`, ttlUsers), async (req, res) => {
    const user = users.find((u) => String(u.id) === req.params.id);
    if (!user) return res.status(404).json({ error: 'User not found' });
    const data = {
      id: user.id,
      username: user.username,
      role: user.role,
      blocked: user.blocked,
    };
    if (req.cacheKey) await cacheSet(req.cacheKey, data, req.cacheTTL);
    return res.json({ source: 'server', data });
  });

  app.put('/users/:id', authMiddleware, roleMiddleware(['admin']), async (req, res) => {
    const { username, role, blocked } = req.body || {};
    const user = users.find((u) => String(u.id) === req.params.id);
    if (!user) return res.status(404).json({ error: 'User not found' });
    if (username !== undefined) user.username = username;
    if (role !== undefined) user.role = role;
    if (blocked !== undefined) user.blocked = blocked;
    await invalidateUsersCache(user.id);
    return res.json({
      id: user.id,
      username: user.username,
      role: user.role,
      blocked: user.blocked,
    });
  });

  app.delete('/users/:id', authMiddleware, roleMiddleware(['admin']), async (req, res) => {
    const user = users.find((u) => String(u.id) === req.params.id);
    if (!user) return res.status(404).json({ error: 'User not found' });
    user.blocked = true;
    await invalidateUsersCache(user.id);
    return res.json({ message: 'User blocked', id: user.id });
  });

  // --------- PRODUCTS (cache reads, seller/admin manage) ----------
  app.get('/products', authMiddleware, cacheMiddleware(() => 'products:all', ttlProducts), async (req, res) => {
    const data = [...products];
    if (req.cacheKey) await cacheSet(req.cacheKey, data, req.cacheTTL);
    return res.json({ source: 'server', data });
  });

  app.get('/products/:id', authMiddleware, cacheMiddleware((r) => `products:${r.params.id}`, ttlProducts), async (req, res) => {
    const p = products.find((x) => String(x.id) === req.params.id);
    if (!p) return res.status(404).json({ error: 'Product not found' });
    if (req.cacheKey) await cacheSet(req.cacheKey, p, req.cacheTTL);
    return res.json({ source: 'server', data: p });
  });

  app.post('/products', authMiddleware, roleMiddleware(['admin', 'seller']), async (req, res) => {
    const { name, price, description } = req.body || {};
    if (!name || price === undefined) {
      return res.status(400).json({ error: 'name and price are required' });
    }
    const p = {
      id: String(products.length + 1),
      name,
      price: Number(price),
      description: description || '',
    };
    products.push(p);
    await invalidateProductsCache();
    return res.status(201).json(p);
  });

  app.put('/products/:id', authMiddleware, roleMiddleware(['admin', 'seller']), async (req, res) => {
    const p = products.find((x) => String(x.id) === req.params.id);
    if (!p) return res.status(404).json({ error: 'Product not found' });
    const { name, price, description } = req.body || {};
    if (name !== undefined) p.name = name;
    if (price !== undefined) p.price = Number(price);
    if (description !== undefined) p.description = description;
    await invalidateProductsCache(p.id);
    return res.json(p);
  });

  app.delete('/products/:id', authMiddleware, roleMiddleware(['admin']), async (req, res) => {
    const idx = products.findIndex((x) => String(x.id) === req.params.id);
    if (idx === -1) return res.status(404).json({ error: 'Product not found' });
    const id = products[idx].id;
    products.splice(idx, 1);
    await invalidateProductsCache(id);
    return res.json({ message: 'Product deleted', id });
  });

  /** Создать первого админа после старта (если нужно через env) */
  app._seedBootstrap = async function seedBootstrap() {
    if (users.length === 0 && process.env.SEED_ADMIN_USER && process.env.SEED_ADMIN_PASS) {
      const passwordHash = await hashPassword(process.env.SEED_ADMIN_PASS, 10);
      users.push({
        id: '1',
        username: process.env.SEED_ADMIN_USER,
        passwordHash,
        role: 'admin',
        blocked: false,
      });
      products.push({
        id: '1',
        name: 'Ноутбук',
        price: 75000,
        description: 'Игровой ноутбук',
      });
      console.log('Bootstrap: создан SEED_ADMIN_USER и демо-товар.');
    }
  };

  return app;
}

module.exports = { createRbacRouter };
