import express from 'express';
import db from '../config/database.js';
import requireAdmin from '../middleware/requireAdmin.js';

const router = express.Router();
router.use(requireAdmin);

// GET /api/admin/messages
router.get('/', async (req, res, next) => {
  try {
    const { status } = req.query;
    let query = 'SELECT * FROM contact_messages';
    const params = [];
    if (status && ['unread', 'read', 'replied', 'archived'].includes(status)) {
      query += ' WHERE status = ?';
      params.push(status);
    }
    query += ' ORDER BY created_at DESC';
    const [rows] = await db.execute(query, params);
    res.json({ success: true, messages: rows });
  } catch (error) {
    next(error);
  }
});

// GET /api/admin/messages/export - CSV export
router.get('/export', async (req, res, next) => {
  try {
    const [rows] = await db.execute('SELECT * FROM contact_messages ORDER BY created_at DESC');
    const header = ['ID', 'Name', 'Email', 'Phone', 'Message', 'Status', 'Admin Notes', 'Created At'];
    const escapeCsv = (val) => {
      if (val === null || val === undefined) return '""';
      const str = String(val).replace(/"/g, '""');
      return `"${str}"`;
    };
    const lines = [
      header.join(','),
      ...rows.map((r) =>
        [
          r.id,
          escapeCsv(r.name),
          escapeCsv(r.email),
          escapeCsv(r.phone),
          escapeCsv(r.message),
          escapeCsv(r.status),
          escapeCsv(r.admin_notes),
          escapeCsv(r.created_at)
        ].join(',')
      )
    ];

    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename="contact_messages.csv"');
    res.send(lines.join('\n'));
  } catch (error) {
    next(error);
  }
});

// PATCH /api/admin/messages/:id
router.patch('/:id', async (req, res, next) => {
  try {
    const { status, admin_notes } = req.body;
    const updates = [];
    const params = [];

    if (status && ['unread', 'read', 'replied', 'archived'].includes(status)) {
      updates.push('status = ?');
      params.push(status);
      if (status === 'replied') {
        updates.push('replied_at = NOW()');
      }
    }
    if (admin_notes !== undefined) {
      updates.push('admin_notes = ?');
      params.push(admin_notes);
    }

    if (!updates.length) {
      return res.status(400).json({ success: false, message: 'No valid fields to update' });
    }

    params.push(req.params.id);
    await db.execute(`UPDATE contact_messages SET ${updates.join(', ')} WHERE id = ?`, params);
    res.json({ success: true, message: 'Message updated successfully' });
  } catch (error) {
    next(error);
  }
});

// DELETE /api/admin/messages/:id
router.delete('/:id', async (req, res, next) => {
  try {
    await db.execute('DELETE FROM contact_messages WHERE id = ?', [req.params.id]);
    res.json({ success: true, message: 'Message deleted successfully' });
  } catch (error) {
    next(error);
  }
});

export default router;
