import express from 'express';
import db from '../config/database.js';
import requireAdmin from '../middleware/requireAdmin.js';
import upload from '../middleware/upload.js';

const router = express.Router();
router.use(requireAdmin);

// GET /api/admin/clients
router.get('/', async (req, res, next) => {
  try {
    const [rows] = await db.execute(
      'SELECT * FROM clients ORDER BY sort_order ASC, id ASC'
    );
    res.json({ success: true, clients: rows });
  } catch (error) {
    next(error);
  }
});

// POST /api/admin/clients
router.post('/', upload.single('logo'), async (req, res, next) => {
  try {
    const { name, website_url = '', category = '', sort_order = 0, is_active = '1', logo_path: bodyLogoPath } = req.body;
    if (!name?.trim()) {
      return res.status(400).json({ success: false, message: 'Client name is required' });
    }

    const logoPath = req.file
      ? `${req.protocol}://${req.get('host')}/uploads/${req.file.filename}`
      : bodyLogoPath || null;

    const [result] = await db.execute(
      `INSERT INTO clients (name, logo_path, website_url, category, sort_order, is_active)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [
        name.trim(),
        logoPath,
        website_url.trim() || null,
        category.trim() || null,
        Number(sort_order) || 0,
        is_active === '1' || is_active === 'true' || is_active === true ? 1 : 0
      ]
    );

    res.status(201).json({
      success: true,
      id: result.insertId,
      logo_path: logoPath,
      message: 'Client added successfully'
    });
  } catch (error) {
    next(error);
  }
});

// PUT /api/admin/clients/reorder - Bulk reorder clients
router.put('/reorder', async (req, res, next) => {
  try {
    const { orderedIds } = req.body;
    if (!Array.isArray(orderedIds)) {
      return res.status(400).json({ success: false, message: 'orderedIds array is required' });
    }
    for (let i = 0; i < orderedIds.length; i++) {
      await db.execute('UPDATE clients SET sort_order = ? WHERE id = ?', [i, orderedIds[i]]);
    }
    res.json({ success: true, message: 'Clients reordered successfully' });
  } catch (error) {
    next(error);
  }
});

// PUT /api/admin/clients/:id
router.put('/:id', upload.single('logo'), async (req, res, next) => {
  try {
    const { name, website_url = '', category = '', sort_order = 0, is_active = '1', logo_path: bodyLogoPath } = req.body;

    const [existing] = await db.execute('SELECT logo_path FROM clients WHERE id = ?', [req.params.id]);
    if (!existing.length) {
      return res.status(404).json({ success: false, message: 'Client not found' });
    }

    const logoPath = req.file
      ? `${req.protocol}://${req.get('host')}/uploads/${req.file.filename}`
      : bodyLogoPath !== undefined
        ? bodyLogoPath
        : existing[0].logo_path;

    await db.execute(
      `UPDATE clients
       SET name = ?, logo_path = ?, website_url = ?, category = ?, sort_order = ?, is_active = ?
       WHERE id = ?`,
      [
        name?.trim(),
        logoPath,
        website_url?.trim() || null,
        category?.trim() || null,
        Number(sort_order) || 0,
        is_active === '1' || is_active === 'true' || is_active === true || is_active === 1 ? 1 : 0,
        req.params.id
      ]
    );

    res.json({ success: true, logo_path: logoPath, message: 'Client updated successfully' });
  } catch (error) {
    next(error);
  }
});

// DELETE /api/admin/clients/:id
router.delete('/:id', async (req, res, next) => {
  try {
    await db.execute('DELETE FROM clients WHERE id = ?', [req.params.id]);
    res.json({ success: true, message: 'Client deleted successfully' });
  } catch (error) {
    next(error);
  }
});

export default router;
