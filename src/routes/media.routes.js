import express from 'express';
import fs from 'fs';
import path from 'path';
import db from '../config/database.js';
import requireAdmin from '../middleware/requireAdmin.js';
import upload, { UPLOADS_DIR } from '../middleware/upload.js';

const router = express.Router();
router.use(requireAdmin);

// GET /api/admin/media
router.get('/', async (req, res, next) => {
  try {
    const [rows] = await db.execute('SELECT * FROM media_files ORDER BY created_at DESC');
    res.json({ success: true, media: rows });
  } catch (error) {
    next(error);
  }
});

// POST /api/admin/media
router.post('/', upload.single('file'), async (req, res, next) => {
  try {
    if (!req.file) {
      return res.status(400).json({ success: false, message: 'No file uploaded' });
    }

    const baseUrl = `${req.protocol}://${req.get('host')}`;
    const filePath = `${baseUrl}/uploads/${req.file.filename}`;
    const altText = req.body.alt_text?.trim() || req.file.originalname;

    const [result] = await db.execute(
      `INSERT INTO media_files (original_name, file_name, file_path, mime_type, file_size, alt_text, uploaded_by)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        req.file.originalname,
        req.file.filename,
        filePath,
        req.file.mimetype,
        req.file.size,
        altText,
        req.admin.id
      ]
    );

    res.status(201).json({
      success: true,
      file: {
        id: result.insertId,
        original_name: req.file.originalname,
        file_name: req.file.filename,
        file_path: filePath,
        mime_type: req.file.mimetype,
        file_size: req.file.size,
        alt_text: altText
      },
      message: 'File uploaded successfully'
    });
  } catch (error) {
    next(error);
  }
});

// DELETE /api/admin/media/:id
router.delete('/:id', async (req, res, next) => {
  try {
    const [rows] = await db.execute('SELECT file_name FROM media_files WHERE id = ?', [req.params.id]);
    if (rows.length) {
      const fullPath = path.join(UPLOADS_DIR, rows[0].file_name);
      if (fs.existsSync(fullPath)) {
        fs.unlinkSync(fullPath);
      }
      await db.execute('DELETE FROM media_files WHERE id = ?', [req.params.id]);
    }
    res.json({ success: true, message: 'File deleted successfully' });
  } catch (error) {
    next(error);
  }
});

export default router;
