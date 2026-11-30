import express from 'express';
import db from '../config/database.js';
import requireAdmin from '../middleware/requireAdmin.js';

const router = express.Router();
router.use(requireAdmin);

// GET /api/admin/settings - Get all settings
router.get('/', async (req, res, next) => {
  try {
    const [rows] = await db.execute(
      'SELECT setting_key, setting_group, setting_value FROM site_settings'
    );
    const settings = {};
    for (const row of rows) {
      try {
        settings[row.setting_key] =
          typeof row.setting_value === 'string'
            ? JSON.parse(row.setting_value)
            : row.setting_value;
      } catch {
        settings[row.setting_key] = row.setting_value;
      }
    }
    res.json({ success: true, settings });
  } catch (error) {
    next(error);
  }
});

// PUT /api/admin/settings - Upsert multiple settings
router.put('/', async (req, res, next) => {
  try {
    const { settings, group = 'general' } = req.body;
    if (!settings || typeof settings !== 'object') {
      return res.status(400).json({
        success: false,
        message: 'Invalid settings payload'
      });
    }

    for (const [key, value] of Object.entries(settings)) {
      const jsonVal = JSON.stringify(value);
      await db.execute(
        `INSERT INTO site_settings (setting_key, setting_group, setting_value, updated_by)
         VALUES (?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE
           setting_group = VALUES(setting_group),
           setting_value = VALUES(setting_value),
           updated_by = VALUES(updated_by)`,
        [key, group, jsonVal, req.admin.id]
      );
    }

    res.json({ success: true, message: 'Settings saved successfully' });
  } catch (error) {
    next(error);
  }
});

// GET /api/admin/settings/navigation - List all navigation items
router.get('/navigation', async (req, res, next) => {
  try {
    const [rows] = await db.execute(
      'SELECT * FROM navigation_items ORDER BY menu_location ASC, sort_order ASC, id ASC'
    );
    res.json({ success: true, items: rows });
  } catch (error) {
    next(error);
  }
});

// POST /api/admin/settings/navigation - Create navigation item
router.post('/navigation', async (req, res, next) => {
  try {
    const { label, url, menu_location = 'header', target = '_self', sort_order = 0, is_active = 1 } = req.body;
    if (!label || !url) {
      return res.status(400).json({ success: false, message: 'Label and URL are required' });
    }
    const [result] = await db.execute(
      `INSERT INTO navigation_items (label, url, menu_location, target, sort_order, is_active)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [label.trim(), url.trim(), menu_location, target, Number(sort_order) || 0, is_active ? 1 : 0]
    );
    res.status(201).json({ success: true, id: result.insertId, message: 'Navigation item added' });
  } catch (error) {
    next(error);
  }
});

// PUT /api/admin/settings/navigation/:id - Update navigation item
router.put('/navigation/:id', async (req, res, next) => {
  try {
    const { label, url, menu_location, target, sort_order, is_active } = req.body;
    await db.execute(
      `UPDATE navigation_items
       SET label = ?, url = ?, menu_location = ?, target = ?, sort_order = ?, is_active = ?
       WHERE id = ?`,
      [
        label?.trim(),
        url?.trim(),
        menu_location || 'header',
        target || '_self',
        Number(sort_order) || 0,
        is_active ? 1 : 0,
        req.params.id
      ]
    );
    res.json({ success: true, message: 'Navigation item updated' });
  } catch (error) {
    next(error);
  }
});

// DELETE /api/admin/settings/navigation/:id - Delete navigation item
router.delete('/navigation/:id', async (req, res, next) => {
  try {
    await db.execute('DELETE FROM navigation_items WHERE id = ?', [req.params.id]);
    res.json({ success: true, message: 'Navigation item deleted' });
  } catch (error) {
    next(error);
  }
});

export default router;
