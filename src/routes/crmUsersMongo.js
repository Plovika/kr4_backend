const { Router } = require('express');
const { CrmUser, crmUserToJson } = require('../db/mongo');

const router = Router();

const unixNow = () => Math.floor(Date.now() / 1000);

router.post('/users', async (req, res) => {
  try {
    const { first_name, last_name, age } = req.body || {};
    if (!first_name || !last_name || age === undefined) {
      return res.status(400).json({ error: 'first_name, last_name, age обязательны' });
    }
    const t = unixNow();
    const doc = new CrmUser({
      first_name,
      last_name,
      age,
      created_at: t,
      updated_at: t,
    });
    await doc.save();
    return res.status(201).json(crmUserToJson(doc));
  } catch (e) {
    return res.status(400).json({ error: e.message });
  }
});

router.get('/users', async (req, res) => {
  try {
    const rows = await CrmUser.find().sort({ _id: 1 }).lean();
    return res.json(rows.map(crmUserToJson));
  } catch (e) {
    return res.status(500).json({ error: e.message });
  }
});

router.get('/users/:id', async (req, res) => {
  try {
    const id = Number(req.params.id);
    const row = await CrmUser.findById(id).lean();
    if (!row) return res.status(404).json({ error: 'Не найдено' });
    return res.json(crmUserToJson(row));
  } catch (e) {
    return res.status(500).json({ error: e.message });
  }
});

router.patch('/users/:id', async (req, res) => {
  try {
    const id = Number(req.params.id);
    const doc = await CrmUser.findById(id);
    if (!doc) return res.status(404).json({ error: 'Не найдено' });
    const { first_name, last_name, age } = req.body || {};
    if (first_name !== undefined) doc.first_name = first_name;
    if (last_name !== undefined) doc.last_name = last_name;
    if (age !== undefined) doc.age = age;
    doc.updated_at = unixNow();
    await doc.save();
    return res.json(crmUserToJson(doc));
  } catch (e) {
    return res.status(400).json({ error: e.message });
  }
});

router.delete('/users/:id', async (req, res) => {
  try {
    const id = Number(req.params.id);
    const doc = await CrmUser.findByIdAndDelete(id).lean();
    if (!doc) return res.status(404).json({ error: 'Не найдено' });
    return res.json({ message: 'deleted' });
  } catch (e) {
    return res.status(500).json({ error: e.message });
  }
});

module.exports = router;
