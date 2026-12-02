import express from 'express';
import bcrypt from 'bcryptjs';
import db from '../config/database.js';
import requireAdmin from '../middleware/requireAdmin.js';

const router = express.Router();
router.use(requireAdmin);

let trashColumnReady = false;
async function ensureTrashColumn() {
  if (trashColumnReady) return;
  try {
    await db.execute('ALTER TABLE activity_logs ADD COLUMN deleted_at DATETIME NULL');
  } catch {
    // Column already exists
  }
  trashColumnReady = true;
}

// GET /api/admin/system/logs
router.get('/logs', async (req, res, next) => {
  try {
    await ensureTrashColumn();
    await db.execute('DELETE FROM activity_logs WHERE deleted_at IS NOT NULL AND deleted_at < NOW() - INTERVAL 30 DAY');

    const isTrash = req.query.trash === '1';
    const [rows] = await db.execute(`
      SELECT al.*, au.name AS admin_name, au.email AS admin_email
      FROM activity_logs al
      LEFT JOIN admin_users au ON au.id = al.admin_user_id
      WHERE ${isTrash ? 'al.deleted_at IS NOT NULL' : 'al.deleted_at IS NULL'}
      ORDER BY ${isTrash ? 'al.deleted_at DESC' : 'al.created_at DESC'}
      LIMIT 100
    `);
    res.json({ success: true, logs: rows });
  } catch (error) {
    next(error);
  }
});

// POST /api/admin/system/logs/trash
router.post('/logs/trash', async (req, res, next) => {
  try {
    await ensureTrashColumn();
    const ids = Array.isArray(req.body?.ids) ? req.body.ids.map(Number).filter(Boolean) : [];
    if (ids.length === 0) return res.status(400).json({ success: false, message: 'No log IDs provided' });
    const placeholders = ids.map(() => '?').join(',');
    await db.execute(`UPDATE activity_logs SET deleted_at = NOW() WHERE id IN (${placeholders})`, ids);
    res.json({ success: true, message: 'Moved to trash' });
  } catch (error) {
    next(error);
  }
});

// POST /api/admin/system/logs/restore
router.post('/logs/restore', async (req, res, next) => {
  try {
    await ensureTrashColumn();
    const ids = Array.isArray(req.body?.ids) ? req.body.ids.map(Number).filter(Boolean) : [];
    if (ids.length === 0) return res.status(400).json({ success: false, message: 'No log IDs provided' });
    const placeholders = ids.map(() => '?').join(',');
    await db.execute(`UPDATE activity_logs SET deleted_at = NULL WHERE id IN (${placeholders})`, ids);
    res.json({ success: true, message: 'Restored from trash' });
  } catch (error) {
    next(error);
  }
});

// POST /api/admin/system/logs/delete-permanent
router.post('/logs/delete-permanent', async (req, res, next) => {
  try {
    await ensureTrashColumn();
    const ids = Array.isArray(req.body?.ids) ? req.body.ids.map(Number).filter(Boolean) : [];
    if (ids.length === 0) return res.status(400).json({ success: false, message: 'No log IDs provided' });
    const placeholders = ids.map(() => '?').join(',');
    await db.execute(`DELETE FROM activity_logs WHERE id IN (${placeholders})`, ids);
    res.json({ success: true, message: 'Permanently deleted' });
  } catch (error) {
    next(error);
  }
});

// GET /api/admin/system/backup/info
router.get('/backup/info', async (req, res, next) => {
  try {
    const tables = [
      'admin_users',
      'site_settings',
      'pages',
      'page_sections',
      'clients',
      'navigation_items',
      'media_files',
      'contact_messages',
      'activity_logs'
    ];
    const counts = {};
    for (const t of tables) {
      const [r] = await db.execute(`SELECT COUNT(*) AS cnt FROM ${t}`);
      counts[t] = Number(r[0].cnt);
    }
    res.json({ success: true, database: process.env.DB_NAME || 'skytracker_db', tables: counts });
  } catch (error) {
    next(error);
  }
});

// GET /api/admin/system/backup/export
router.get('/backup/export', async (req, res, next) => {
  try {
    const [settings] = await db.execute('SELECT * FROM site_settings');
    const [pages] = await db.execute('SELECT * FROM pages');
    const [sections] = await db.execute('SELECT * FROM page_sections');
    const [clients] = await db.execute('SELECT * FROM clients');
    const [navigation] = await db.execute('SELECT * FROM navigation_items');
    const [messages] = await db.execute('SELECT * FROM contact_messages');

    const payload = {
      exported_at: new Date().toISOString(),
      database: process.env.DB_NAME || 'skytracker_db',
      data: { settings, pages, sections, clients, navigation, messages }
    };

    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Content-Disposition', 'attachment; filename="skytracker_backup.json"');
    res.send(JSON.stringify(payload, null, 2));
  } catch (error) {
    next(error);
  }
});

// PUT /api/admin/system/profile
router.put('/profile', async (req, res, next) => {
  try {
    const { name, email, currentPassword, newPassword } = req.body;
    if (!name?.trim()) {
      return res.status(400).json({ success: false, message: 'Name is required' });
    }
    if (!email?.trim()) {
      return res.status(400).json({ success: false, message: 'Email is required' });
    }

    const [dup] = await db.execute(
      'SELECT id FROM admin_users WHERE email = ? AND id != ? LIMIT 1',
      [email.trim(), req.admin.id]
    );
    if (dup.length > 0) {
      return res.status(400).json({ success: false, message: 'Email is already in use by another admin' });
    }

    if (newPassword) {
      if (!currentPassword) {
        return res.status(400).json({ success: false, message: 'Current password is required to set a new password' });
      }
      const [rows] = await db.execute('SELECT password_hash FROM admin_users WHERE id = ?', [req.admin.id]);
      const valid = rows[0] && (await bcrypt.compare(currentPassword, rows[0].password_hash));
      if (!valid) {
        return res.status(401).json({ success: false, message: 'Current password is incorrect' });
      }
      const hash = await bcrypt.hash(newPassword, 10);
      await db.execute('UPDATE admin_users SET name = ?, email = ?, password_hash = ? WHERE id = ?', [
        name.trim(),
        email.trim(),
        hash,
        req.admin.id
      ]);
    } else {
      await db.execute('UPDATE admin_users SET name = ?, email = ? WHERE id = ?', [
        name.trim(),
        email.trim(),
        req.admin.id
      ]);
    }

    res.json({ success: true, message: 'Profile updated successfully' });
  } catch (error) {
    next(error);
  }
});

export default router;
