import express from 'express';
import nodemailer from 'nodemailer';
import db from '../config/database.js';
import requireAdmin from '../middleware/requireAdmin.js';

const router = express.Router();
router.use(requireAdmin);

let msgTrashReady = false;
async function ensureMsgTrashColumn() {
  if (msgTrashReady) return;
  try {
    await db.execute('ALTER TABLE contact_messages ADD COLUMN deleted_at DATETIME NULL');
  } catch {
    // Column already exists
  }
  msgTrashReady = true;
}

// GET /api/admin/messages
router.get('/', async (req, res, next) => {
  try {
    await ensureMsgTrashColumn();
    await db.execute('DELETE FROM contact_messages WHERE deleted_at IS NOT NULL AND deleted_at < NOW() - INTERVAL 30 DAY');

    const { status, trash } = req.query;
    const isTrash = trash === '1';
    let query = `SELECT * FROM contact_messages WHERE ${isTrash ? 'deleted_at IS NOT NULL' : 'deleted_at IS NULL'}`;
    const params = [];
    if (!isTrash && status && ['unread', 'read', 'replied', 'archived'].includes(status)) {
      query += ' AND status = ?';
      params.push(status);
    }
    query += isTrash ? ' ORDER BY deleted_at DESC' : ' ORDER BY created_at DESC';
    const [rows] = await db.execute(query, params);
    res.json({ success: true, messages: rows });
  } catch (error) {
    next(error);
  }
});

// POST /api/admin/messages/trash
router.post('/trash', async (req, res, next) => {
  try {
    await ensureMsgTrashColumn();
    const ids = Array.isArray(req.body?.ids) ? req.body.ids.map(Number).filter(Boolean) : [];
    if (ids.length === 0) return res.status(400).json({ success: false, message: 'No message IDs provided' });
    const placeholders = ids.map(() => '?').join(',');
    await db.execute(`UPDATE contact_messages SET deleted_at = NOW() WHERE id IN (${placeholders})`, ids);
    res.json({ success: true, message: 'Moved to trash' });
  } catch (error) {
    next(error);
  }
});

// POST /api/admin/messages/restore
router.post('/restore', async (req, res, next) => {
  try {
    await ensureMsgTrashColumn();
    const ids = Array.isArray(req.body?.ids) ? req.body.ids.map(Number).filter(Boolean) : [];
    if (ids.length === 0) return res.status(400).json({ success: false, message: 'No message IDs provided' });
    const placeholders = ids.map(() => '?').join(',');
    await db.execute(`UPDATE contact_messages SET deleted_at = NULL WHERE id IN (${placeholders})`, ids);
    res.json({ success: true, message: 'Restored from trash' });
  } catch (error) {
    next(error);
  }
});

// POST /api/admin/messages/delete-permanent
router.post('/delete-permanent', async (req, res, next) => {
  try {
    await ensureMsgTrashColumn();
    const ids = Array.isArray(req.body?.ids) ? req.body.ids.map(Number).filter(Boolean) : [];
    if (ids.length === 0) return res.status(400).json({ success: false, message: 'No message IDs provided' });
    const placeholders = ids.map(() => '?').join(',');
    await db.execute(`DELETE FROM contact_messages WHERE id IN (${placeholders})`, ids);
    res.json({ success: true, message: 'Permanently deleted' });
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

// POST /api/admin/messages/:id/reply
router.post('/:id/reply', async (req, res, next) => {
  try {
    const { subject, message } = req.body;
    if (!message || !message.trim()) {
      return res.status(400).json({ success: false, message: 'Reply message is required' });
    }

    const [msgRows] = await db.execute('SELECT * FROM contact_messages WHERE id = ?', [req.params.id]);
    const contact = msgRows[0];
    if (!contact) {
      return res.status(404).json({ success: false, message: 'Message not found' });
    }

    const [mailRows] = await db.execute("SELECT setting_value FROM site_settings WHERE setting_key = 'mail'");
    let mail = {};
    if (mailRows[0]?.setting_value) {
      try {
        mail = typeof mailRows[0].setting_value === 'string' ? JSON.parse(mailRows[0].setting_value) : mailRows[0].setting_value;
      } catch {
        mail = {};
      }
    }

    if (!mail.smtp_host || !mail.smtp_user || !mail.smtp_pass) {
      return res.status(400).json({
        success: false,
        message: 'SMTP is not configured. Please configure SMTP in Webmail Settings first.'
      });
    }

    const port = Number(mail.smtp_port) || 465;
    const transporter = nodemailer.createTransport({
      host: mail.smtp_host,
      port,
      secure: mail.smtp_encryption === 'ssl' || port === 465,
      auth: {
        user: mail.smtp_user,
        pass: mail.smtp_pass
      }
    });

    await transporter.sendMail({
      from: `"${mail.from_name || 'AI Workspace Center'}" <${mail.from_email || mail.smtp_user}>`,
      to: contact.email,
      subject: (subject || `Re: Inquiry from ${contact.name}`).trim(),
      text: message.trim()
    });

    await db.execute("UPDATE contact_messages SET status = 'replied' WHERE id = ?", [req.params.id]);
    res.json({ success: true, message: 'Reply sent successfully' });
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
