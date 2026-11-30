import express from 'express';
import bcrypt from 'bcryptjs';
import db from '../config/database.js';
import requireAdmin from '../middleware/requireAdmin.js';

const router = express.Router();
router.use(requireAdmin);

// GET /api/admin/users
router.get('/', async (req, res, next) => {
  try {
    const [rows] = await db.execute(
      `SELECT id, name, email, role, is_active, last_login_at, created_at
       FROM admin_users
       ORDER BY created_at DESC`
    );
    res.json({ success: true, users: rows });
  } catch (error) {
    next(error);
  }
});

// POST /api/admin/users
router.post('/', async (req, res, next) => {
  try {
    const { name, email, password, role = 'editor' } = req.body;
    if (!name?.trim() || !email?.trim() || !password) {
      return res.status(400).json({ success: false, message: 'Name, email, and password are required' });
    }
    const cleanEmail = email.trim().toLowerCase();
    const hash = await bcrypt.hash(password, 10);
    const [result] = await db.execute(
      `INSERT INTO admin_users (name, email, password_hash, role, is_active)
       VALUES (?, ?, ?, ?, 1)`,
      [name.trim(), cleanEmail, hash, ['super_admin', 'admin', 'editor'].includes(role) ? role : 'editor']
    );
    res.status(201).json({ success: true, id: result.insertId, message: 'Admin user created' });
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ success: false, message: 'Email already exists' });
    }
    next(error);
  }
});

// PATCH /api/admin/users/:id/status
router.patch('/:id/status', async (req, res, next) => {
  try {
    if (Number(req.params.id) === req.admin.id) {
      return res.status(400).json({ success: false, message: 'Cannot deactivate your own account' });
    }
    const { is_active } = req.body;
    await db.execute('UPDATE admin_users SET is_active = ? WHERE id = ?', [is_active ? 1 : 0, req.params.id]);
    res.json({ success: true, message: 'User status updated' });
  } catch (error) {
    next(error);
  }
});

// DELETE /api/admin/users/:id
router.delete('/:id', async (req, res, next) => {
  try {
    if (Number(req.params.id) === req.admin.id) {
      return res.status(400).json({ success: false, message: 'Cannot delete your own account' });
    }
    await db.execute('DELETE FROM admin_users WHERE id = ?', [req.params.id]);
    res.json({ success: true, message: 'User deleted' });
  } catch (error) {
    next(error);
  }
});

export default router;
