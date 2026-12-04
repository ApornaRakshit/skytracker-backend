import express from 'express';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import db from '../config/database.js';
import requireAdmin from '../middleware/requireAdmin.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ABOUT_UPLOADS_DIR = path.resolve(__dirname, '../../uploads/about');
if (!fs.existsSync(ABOUT_UPLOADS_DIR)) {
  fs.mkdirSync(ABOUT_UPLOADS_DIR, { recursive: true });
}

const aboutStorage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, ABOUT_UPLOADS_DIR),
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const base = path
      .basename(file.originalname, ext)
      .replace(/[^a-zA-Z0-9_-]/g, '_')
      .slice(0, 40);
    const rand = Math.random().toString(36).slice(2, 8);
    cb(null, `${Date.now()}-${rand}-${base}${ext}`);
  }
});

const aboutUpload = multer({
  storage: aboutStorage,
  fileFilter: (req, file, cb) => {
    const allowed = ['image/png', 'image/jpeg', 'image/jpg', 'image/webp'];
    if (allowed.includes(file.mimetype)) cb(null, true);
    else cb(new Error('Only PNG, JPG, JPEG, and WebP images are allowed'));
  },
  limits: { fileSize: 8 * 1024 * 1024 }
});

const router = express.Router();

export const DEFAULT_ABOUT_PAGE = {
  general: {
    seo_title: 'About Us | AI Workspace Center',
    meta_description: 'Learn about Sky Tracker Limited - Event Activation & Distribution.',
    background_color: '#000000',
    content_width: '1200px',
    section_spacing: 64
  },
  about_hero: {
    visible: true,
    heading_first: 'ABOUT',
    heading_second: 'SKY TRACKER',
    subtitle: 'Innovative Solutions. Lasting Impact.',
    heading_color: '#FFFFFF',
    accent_color: '#22C55E',
    subtitle_color: '#FFFFFF',
    height: '400px',
    background_image: '/assets/about-defaults/about-hero.png',
    background_position_x: 'right',
    background_position_y: 'center',
    overlay_opacity: 0.35,
    show_diagonal_accent: true
  },
  who_we_are: {
    visible: true,
    order: 1,
    icon: 'Target',
    image_url: '',
    heading: 'WHO WE ARE',
    paragraphs: [
      'Sky Tracker is a leading event activation and distribution company, dedicated to delivering creative and effective solutions that connect brands with their audience.',
      'With a passion for innovation and a commitment to excellence, we help businesses grow and make an impact.'
    ],
    text_color: '#FFFFFF',
    icon_color: '#22C55E'
  },
  what_we_do: {
    visible: true,
    order: 2,
    icon: 'Lightbulb',
    image_url: '',
    heading: 'WHAT WE DO',
    paragraphs: [
      'We specialize in event activation, brand distribution and creative marketing solutions that help our clients achieve their goals.',
      'From nationwide retail distribution to high-impact brand activations, our team executes every campaign with precision.'
    ],
    text_color: '#FFFFFF',
    icon_color: '#22C55E'
  }
};

function mergeAbout(saved) {
  const src = saved && typeof saved === 'object' ? saved : {};
  return {
    general: { ...DEFAULT_ABOUT_PAGE.general, ...(src.general || {}) },
    about_hero: { ...DEFAULT_ABOUT_PAGE.about_hero, ...(src.about_hero || {}) },
    who_we_are: {
      ...DEFAULT_ABOUT_PAGE.who_we_are,
      ...(src.who_we_are || {}),
      paragraphs: Array.isArray(src.who_we_are?.paragraphs)
        ? src.who_we_are.paragraphs
        : DEFAULT_ABOUT_PAGE.who_we_are.paragraphs
    },
    what_we_do: {
      ...DEFAULT_ABOUT_PAGE.what_we_do,
      ...(src.what_we_do || {}),
      paragraphs: Array.isArray(src.what_we_do?.paragraphs)
        ? src.what_we_do.paragraphs
        : DEFAULT_ABOUT_PAGE.what_we_do.paragraphs
    }
  };
}

async function getAboutFromDb() {
  const [rows] = await db.execute(
    "SELECT setting_value FROM site_settings WHERE setting_key = 'about_page_v2' LIMIT 1"
  );
  if (!rows.length) return mergeAbout({});
  try {
    const parsed =
      typeof rows[0].setting_value === 'string'
        ? JSON.parse(rows[0].setting_value)
        : rows[0].setting_value;
    return mergeAbout(parsed);
  } catch {
    return mergeAbout({});
  }
}

// Public: GET /api/pages/about
router.get('/pages/about', async (req, res, next) => {
  try {
    const about = await getAboutFromDb();
    res.json({ success: true, about });
  } catch (error) {
    next(error);
  }
});

// Admin: GET /api/admin/pages/about
router.get('/admin/pages/about', requireAdmin, async (req, res, next) => {
  try {
    const about = await getAboutFromDb();
    res.json({ success: true, about, defaults: DEFAULT_ABOUT_PAGE });
  } catch (error) {
    next(error);
  }
});

// Admin: PUT /api/admin/pages/about
router.put('/admin/pages/about', requireAdmin, async (req, res, next) => {
  try {
    const payload = req.body?.about || req.body;
    if (!payload || typeof payload !== 'object') {
      return res.status(400).json({ success: false, message: 'Invalid about payload' });
    }
    const merged = mergeAbout(payload);
    await db.execute(
      `INSERT INTO site_settings (setting_key, setting_group, setting_value, updated_by)
       VALUES ('about_page_v2', 'pages', ?, ?)
       ON DUPLICATE KEY UPDATE
         setting_group = 'pages',
         setting_value = VALUES(setting_value),
         updated_by = VALUES(updated_by)`,
      [JSON.stringify(merged), req.admin.id]
    );
    res.json({ success: true, about: merged, message: 'About Us page saved successfully' });
  } catch (error) {
    next(error);
  }
});

// Admin: POST /api/admin/pages/about/upload
router.post('/admin/pages/about/upload', requireAdmin, (req, res, next) => {
  aboutUpload.single('image')(req, res, async (err) => {
    if (err) {
      return res.status(400).json({ success: false, message: err.message || 'Upload failed' });
    }
    if (!req.file) {
      return res.status(400).json({ success: false, message: 'No image file provided' });
    }
    try {
      const baseUrl = `${req.protocol}://${req.get('host')}`;
      const publicUrl = `${baseUrl}/uploads/about/${req.file.filename}`;
      await db.execute(
        `INSERT INTO media_files (file_name, original_name, file_path, mime_type, file_size, uploaded_by)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [
          req.file.filename,
          req.file.originalname,
          publicUrl,
          req.file.mimetype,
          req.file.size,
          req.admin.id
        ]
      );
      res.status(201).json({ success: true, url: publicUrl });
    } catch (error) {
      next(error);
    }
  });
});

export default router;
