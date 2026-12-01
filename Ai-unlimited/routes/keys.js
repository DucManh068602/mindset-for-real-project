const express = require('express');
const router = express.Router();
const { addKey, updateKey, deleteKey, getKeyStatus, loadKeysFromDB } = require('../services/geminiKeyRotation');

router.get('/', async (req, res) => {
  try {
    const keys = getKeyStatus();
    res.json({ keys });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.post('/', async (req, res) => {
  try {
    const { key, name, priority } = req.body;
    
    if (!key) {
      return res.status(400).json({ error: 'Key is required' });
    }
    
    const result = await addKey(key, name || '', priority || 0);
    res.json({ success: true, key: result });
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

router.put('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const { name, isActive, priority } = req.body;
    
    const result = await updateKey(id, { name, isActive, priority });
    if (!result) {
      return res.status(404).json({ error: 'Key not found' });
    }
    res.json({ success: true, key: result });
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

router.delete('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    await deleteKey(id);
    res.json({ success: true });
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

router.post('/reload', async (req, res) => {
  try {
    await loadKeysFromDB();
    res.json({ success: true, message: 'Keys reloaded from database' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

module.exports = router;