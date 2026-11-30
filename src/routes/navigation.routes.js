import express from 'express';
import db from '../config/database.js';
import requireAdmin from '../middleware/requireAdmin.js';

const router = express.Router();

// GET /api/navigation - Public active navigation items
router.get('/navigation', async (req, res, next) => {
  try {
    const [rows] = await db.execute(
      `SELECT id, parent_id, label, url, menu_location, target, sort_order
       FROM navigation_items
       WHERE is_active = 1
       ORDER BY sort_order ASC, id ASC`
    );
    res.json({ success: true, items: rows });
  } catch (error) {
    next(error);
  }
});

// GET /api/admin/navigation - All navigation items
router.get('/admin/navigation', requireAdmin, async (req, res, next) => {
  try {
    const [rows] = await db.execute(
      'SELECT * FROM navigation_items ORDER BY sort_order ASC, id ASC'
    );
    res.json({ success: true, items: rows });
  } catch (error) {
    next(error);
  }
});

// POST /api/admin/navigation - Create navigation item
router.post('/admin/navigation', requireAdmin, async (req, res, next) => {
  try {
    const {
      parent_id = null,
      label,
      url,
      menu_location = 'footer',
      target = '_self',
      sort_order = 0,
      is_active = 1
    } = req.body;

    if (!label?.trim() || !url?.trim()) {
      return res.status(400).json({ success: false, message: 'Label and URL are required' });
    }

    const [result] = await db.execute(
      `INSERT INTO navigation_items (parent_id, label, url, menu_location, target, sort_order, is_active)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [parent_id || null, label.trim(), url.trim(), menu_location, target, Number(sort_order) || 0, is_active ? 1 : 0]
    );

    res.status(201).json({
      success: true,
      id: result.insertId,
      message: 'Navigation item added'
    });
  } catch (error) {
    next(error);
  }
});

// PUT /api/admin/navigation/:id - Update navigation item
router.put('/admin/navigation/:id', requireAdmin, async (req, res, next) => {
  try {
    const { id } = req.params;
    const { parent_id = null, label, url, menu_location, target, sort_order, is_active } = req.body;

    if (!label?.trim() || !url?.trim()) {
      return res.status(400).json({ success: false, message: 'Label and URL are required' });
    }

    await db.execute(
      `UPDATE navigation_items
       SET parent_id = ?, label = ?, url = ?, menu_location = ?, target = ?, sort_order = ?, is_active = ?
       WHERE id = ?`,
      [
        parent_id || null,
        label.trim(),
        url.trim(),
        menu_location || 'footer',
        target || '_self',
        Number(sort_order) || 0,
        is_active ? 1 : 0,
        id
      ]
    );

    res.json({ success: true, message: 'Navigation item updated' });
  } catch (error) {
    next(error);
  }
});

// DELETE /api/admin/navigation/:id - Delete navigation item
router.delete('/admin/navigation/:id', requireAdmin, async (req, res, next) => {
  try {
    await db.execute('DELETE FROM navigation_items WHERE id = ?', [req.params.id]);
    res.json({ success: true, message: 'Navigation item deleted' });
  } catch (error) {
    next(error);
  }
});

export default router;
