const { Router } = require('express');
const { CrmUser, crmUserToJson } = require('../db/postgres');

const router = Router();

router.post('/users', async (req, res) => {
  try {
    const { first_name, last_name, age } = req.body || {};
    if (!first_name || !last_name || age === undefined) {
      return res.status(400).json({ error: 'first_name, last_name, age обязательны' });
    }
    const row = await CrmUser.create({ first_name, last_name, age });
    return res.status(201).json(crmUserToJson(row));
  } catch (e) {
    return res.status(400).json({ error: e.message });
  }
});

router.get('/users', async (req, res) => {
  try {
    const rows = await CrmUser.findAll({ order: [['id', 'ASC']] });
    return res.json(rows.map(crmUserToJson));
  } catch (e) {
    return res.status(500).json({ error: e.message });
  }
});

router.get('/users/:id', async (req, res) => {
  try {
    const row = await CrmUser.findByPk(req.params.id);
    if (!row) return res.status(404).json({ error: 'Не найдено' });
    return res.json(crmUserToJson(row));
  } catch (e) {
    return res.status(500).json({ error: e.message });
  }
});

router.patch('/users/:id', async (req, res) => {
  try {
    const row = await CrmUser.findByPk(req.params.id);
    if (!row) return res.status(404).json({ error: 'Не найдено' });
    const { first_name, last_name, age } = req.body || {};
    if (first_name !== undefined) row.first_name = first_name;
    if (last_name !== undefined) row.last_name = last_name;
    if (age !== undefined) row.age = age;
    await row.save();
    return res.json(crmUserToJson(row));
  } catch (e) {
    return res.status(400).json({ error: e.message });
  }
});

router.delete('/users/:id', async (req, res) => {
  try {
    const n = await CrmUser.destroy({ where: { id: req.params.id } });
    if (!n) return res.status(404).json({ error: 'Не найдено' });
    return res.json({ message: 'deleted' });
  } catch (e) {
    return res.status(500).json({ error: e.message });
  }
});

module.exports = router;
