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

    const cleanUrlCheck = url.trim();
    const [dupRows] = await db.execute(
      'SELECT id, label FROM navigation_items WHERE LOWER(url) = LOWER(?) LIMIT 1',
      [cleanUrlCheck]
    );
    if (dupRows.length > 0) {
      return res.status(409).json({
        success: false,
        message: `This URL (${cleanUrlCheck}) already exists under "${dupRows[0].label}". Please enter a different URL.`
      });
    }

    const [result] = await db.execute(
      `INSERT INTO navigation_items (parent_id, label, url, menu_location, target, sort_order, is_active)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [parent_id || null, label.trim(), url.trim(), menu_location, target, Number(sort_order) || 0, is_active ? 1 : 0]
    );

    const cleanUrl = url.trim();
    if (cleanUrl.startsWith('/') && cleanUrl !== '/') {
      const slug = cleanUrl.replace(/^\//, '').toLowerCase();
      const builtinSlugs = new Set(['about', 'clients', 'partners', 'partner', 'contact', 'home']);
      if (slug && !builtinSlugs.has(slug)) {
        const [existingPage] = await db.execute('SELECT id FROM pages WHERE slug = ?', [slug]);
        if (!existingPage.length) {
          await db.execute(
            `INSERT INTO pages (title, slug, status, published_at, created_by, updated_by)
             VALUES (?, ?, 'published', NOW(), ?, ?)`,
            [label.trim(), slug, req.admin.id, req.admin.id]
          ).catch(() => {});
        }
      }
    }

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

    const cleanUrlCheck = url.trim();
    const [dupRows] = await db.execute(
      'SELECT id, label FROM navigation_items WHERE LOWER(url) = LOWER(?) LIMIT 1',
      [cleanUrlCheck]
    );
    if (dupRows.length > 0) {
      return res.status(409).json({
        success: false,
        message: `This URL (${cleanUrlCheck}) already exists under "${dupRows[0].label}". Please enter a different URL.`
      });
    }

    const [existingRows] = await db.execute('SELECT url FROM navigation_items WHERE id = ?', [id]);
    const oldUrl = existingRows[0]?.url || '';
    const newUrl = url.trim();

    const [putDupRows] = await db.execute(
      'SELECT id, label FROM navigation_items WHERE LOWER(url) = LOWER(?) AND id != ? LIMIT 1',
      [newUrl, id]
    );
    if (putDupRows.length > 0) {
      return res.status(409).json({
        success: false,
        message: `This URL (${newUrl}) already exists under "${putDupRows[0].label}". Please enter a different URL.`
      });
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

    if (oldUrl && newUrl && oldUrl !== newUrl && oldUrl.startsWith('/') && newUrl.startsWith('/')) {
      const oldSlug = oldUrl.replace(/^\//, '');
      const newSlug = newUrl.replace(/^\//, '');
      if (oldSlug && newSlug) {
        const [upd] = await db.execute('UPDATE pages SET title = ?, slug = ? WHERE slug = ?', [label.trim(), newSlug, oldSlug]).catch(() => [{ affectedRows: 0 }]);
        if (!upd?.affectedRows) {
          await db.execute('UPDATE pages SET title = ?, slug = ? WHERE LOWER(title) = LOWER(?)', [label.trim(), newSlug, label.trim()]).catch(() => {});
        }
      }
    }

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
