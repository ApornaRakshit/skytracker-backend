import express from 'express';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import db from '../config/database.js';
import requireAdmin from '../middleware/requireAdmin.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const HOMEPAGE_UPLOADS_DIR = path.resolve(__dirname, '../../uploads/homepage');
if (!fs.existsSync(HOMEPAGE_UPLOADS_DIR)) {
  fs.mkdirSync(HOMEPAGE_UPLOADS_DIR, { recursive: true });
}

const homepageStorage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, HOMEPAGE_UPLOADS_DIR),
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

const homepageUpload = multer({
  storage: homepageStorage,
  fileFilter: (req, file, cb) => {
    const allowed = ['image/png', 'image/jpeg', 'image/jpg', 'image/webp'];
    if (allowed.includes(file.mimetype)) cb(null, true);
    else cb(new Error('Only PNG, JPG, JPEG, and WebP images are allowed'));
  },
  limits: { fileSize: 8 * 1024 * 1024 }
});

const router = express.Router();

export const DEFAULT_HOMEPAGE_SETTINGS = {
  header: {
    visible: true,
    logo_url: '',
    logo_width: 44,
    logo_height: 44,
    logo_position: 'left',
    logo_alignment: 'left',
    company_name: 'SKY TRACKER',
    tagline: 'EVENT ACTIVATION | DISTRIBUTION',
    show_tagline: true,
    background_color: '#000000',
    border_color: '#1f1f23'
  },
  hero: {
    visible: true,
    badge_text: 'Authorized Reseller',
    heading: 'WELCOME TO',
    subheading: 'SKY TRACKER',
    tagline: 'Your Brand. Our Commitment.',
    highlights: ['100% Genuine', 'Instant Access', 'Best Price'],
    cta_primary_text: 'Explore Services',
    cta_primary_url: '/clients',
    cta_secondary_text: 'Contact Us',
    cta_secondary_url: '/contact',
    right_image: '',
    right_image_max_width: 680,
    right_image_max_height: 500,
    right_image_align_x: 'center',
    right_image_align_y: 'bottom',
    right_image_padding_top: 0,
    right_image_padding_right: 0,
    right_image_padding_bottom: 0,
    right_image_padding_left: 0,
    right_image_margin_top: 36,
    right_image_margin_right: 0,
    right_image_margin_bottom: 0,
    right_image_margin_left: 0,
    mobile_image_position: 'after_text_before_buttons',
    mobile_text_align: 'left',
    mobile_right_image_max_width: 360,
    mobile_right_image_max_height: 260,
    mobile_right_image_align_x: 'center',
    mobile_right_image_padding_top: 0,
    mobile_right_image_padding_right: 0,
    mobile_right_image_padding_bottom: 0,
    mobile_right_image_padding_left: 0,
    mobile_right_image_margin_top: 8,
    mobile_right_image_margin_right: 0,
    mobile_right_image_margin_bottom: 8,
    mobile_right_image_margin_left: 0,
    mobile_background_image: '',
    mobile_background_position_x: 'center',
    mobile_background_position_y: 'center',
    mobile_background_size: 'cover',
    features: [
      { title: 'Instant Activation', subtitle: 'Get started in minutes' },
      { title: 'Secure & Trusted', subtitle: 'Your data is safe with us' },
      { title: '24/7 Support', subtitle: 'Always here to help' },
      { title: 'Best Partner', subtitle: 'Grow together with us' }
    ],
    heading_color: '#FFFFFF',
    subheading_color: '#22C55E',
    tagline_color: '#D1D5DB',
    accent_color: '#22C55E',
    font_size: 52,
    font_weight: 800,
    text_align: 'left',
    desktop_text_align: 'left',
    left_offset: '5%',
    vertical_align: 'center',
    show_heading: true,
    show_tagline: true,
    background_color: '#000000',
    background_image: '/assets/homepage-defaults/hero-background.png',
    background_position_x: 'center',
    background_position_y: 'center',
    background_size: 'cover',
    overlay_color: '#000000',
    overlay_opacity: 0.25,
    height: '72vh',
    background_visible: true
  },
  social: {
    facebook: 'https://facebook.com',
    instagram: 'https://instagram.com',
    youtube: 'https://youtube.com',
    whatsapp: 'https://whatsapp.com',
    visible: true,
    icon_size: 16,
    order: ['facebook', 'instagram', 'youtube', 'whatsapp']
  },
  skyline: {
    visible: true,
    image_url: '/assets/homepage-defaults/footer-skyline.png',
    height: 110,
    width: '100%',
    alignment: 'center',
    vertical_position: 'bottom',
    background_color: '#000000'
  },
  footer: {
    visible: true,
    copyright_text: 'Sky Tracker Limited © All Rights Reserved',
    description: '',
    background_color: '#22C55E',
    copyright_bg_color: '#000000',
    text_color: '#FFFFFF',
    alignment: 'center',
    show_navigation: true
  }
};

function mergeHomepage(saved) {
  const src = saved && typeof saved === 'object' ? saved : {};
  return {
    header: { ...DEFAULT_HOMEPAGE_SETTINGS.header, ...(src.header || {}) },
    hero: { ...DEFAULT_HOMEPAGE_SETTINGS.hero, ...(src.hero || {}) },
    social: { ...DEFAULT_HOMEPAGE_SETTINGS.social, ...(src.social || {}) },
    skyline: { ...DEFAULT_HOMEPAGE_SETTINGS.skyline, ...(src.skyline || {}) },
    footer: { ...DEFAULT_HOMEPAGE_SETTINGS.footer, ...(src.footer || {}) }
  };
}

async function getHomepageFromDb() {
  const [rows] = await db.execute(
    "SELECT setting_value FROM site_settings WHERE setting_key = 'homepage' LIMIT 1"
  );
  if (!rows.length) return mergeHomepage({});
  try {
    const parsed =
      typeof rows[0].setting_value === 'string'
        ? JSON.parse(rows[0].setting_value)
        : rows[0].setting_value;
    return mergeHomepage(parsed);
  } catch {
    return mergeHomepage({});
  }
}

// GET /api/homepage - Public published/visible homepage data
router.get('/homepage', async (req, res, next) => {
  try {
    const homepage = await getHomepageFromDb();
    res.json({ success: true, homepage });
  } catch (error) {
    next(error);
  }
});

// GET /api/admin/homepage - Admin full homepage config
router.get('/admin/homepage', requireAdmin, async (req, res, next) => {
  try {
    const homepage = await getHomepageFromDb();
    res.json({ success: true, homepage, defaults: DEFAULT_HOMEPAGE_SETTINGS });
  } catch (error) {
    next(error);
  }
});

// PUT /api/admin/homepage - Admin update homepage config
router.put('/admin/homepage', requireAdmin, async (req, res, next) => {
  try {
    const payload = req.body?.homepage || req.body;
    if (!payload || typeof payload !== 'object') {
      return res.status(400).json({ success: false, message: 'Invalid homepage payload' });
    }

    const merged = mergeHomepage(payload);
    const jsonVal = JSON.stringify(merged);

    await db.execute(
      `INSERT INTO site_settings (setting_key, setting_group, setting_value, updated_by)
       VALUES ('homepage', 'homepage', ?, ?)
       ON DUPLICATE KEY UPDATE
         setting_group = 'homepage',
         setting_value = VALUES(setting_value),
         updated_by = VALUES(updated_by)`,
      [jsonVal, req.admin.id]
    );

    res.json({ success: true, homepage: merged, message: 'Homepage settings saved successfully' });
  } catch (error) {
    next(error);
  }
});

// POST /api/admin/homepage/upload - Upload homepage image (logo, hero bg, skyline)
router.post('/admin/homepage/upload', requireAdmin, (req, res, next) => {
  homepageUpload.single('image')(req, res, async (err) => {
    if (err) {
      return res.status(400).json({ success: false, message: err.message || 'Upload failed' });
    }
    if (!req.file) {
      return res.status(400).json({ success: false, message: 'No image file provided' });
    }
    try {
      const baseUrl = `${req.protocol}://${req.get('host')}`;
      const publicUrl = `${baseUrl}/uploads/homepage/${req.file.filename}`;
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
      res.status(201).json({
        success: true,
        url: publicUrl,
        file: {
          file_name: req.file.filename,
          original_name: req.file.originalname,
          file_path: publicUrl,
          mime_type: req.file.mimetype,
          file_size: req.file.size
        }
      });
    } catch (error) {
      next(error);
    }
  });
});

export const DEFAULT_ABOUT_SETTINGS = {
  background_color: '#3a3a3c',
  accent_color: '#22C55E',
  leader_image: '',
  leader_first_name: 'Doza',
  leader_last_name: 'Alan',
  quote_1: 'He believes that Event and Communication are the most powerful marketing tool for any organization.',
  quote_2: '"Sky Tracker Ltd is here to actively contribute in a dynamic environment to build a positive reputation and image through quality service."',
  motto_text: 'ALL OUR IDEAS ARE BIG EVEN THE SMALL ONES!',
  team_title: 'The Team',
  team_para_1: 'We are young enthusiasts motivated to deliver effectively & efficiently',
  team_para_2: 'Our focus is on developing your brand through meaningful and powerful engagements',
  team_para_3: 'All our ideas are BIG...\n...even the small ones',
  watermark_text: 'About Us'
};

async function getAboutFromDb() {
  const [rows] = await db.execute(
    "SELECT setting_value FROM site_settings WHERE setting_key = 'about_page' LIMIT 1"
  );
  if (!rows.length) return { ...DEFAULT_ABOUT_SETTINGS };
  try {
    const parsed =
      typeof rows[0].setting_value === 'string'
        ? JSON.parse(rows[0].setting_value)
        : rows[0].setting_value;
    return { ...DEFAULT_ABOUT_SETTINGS, ...(parsed || {}) };
  } catch {
    return { ...DEFAULT_ABOUT_SETTINGS };
  }
}

router.get('/about', async (req, res, next) => {
  try {
    const about = await getAboutFromDb();
    res.json({ success: true, about });
  } catch (error) {
    next(error);
  }
});

router.get('/admin/about', requireAdmin, async (req, res, next) => {
  try {
    const about = await getAboutFromDb();
    res.json({ success: true, about });
  } catch (error) {
    next(error);
  }
});

router.put('/admin/about', requireAdmin, async (req, res, next) => {
  try {
    const payload = req.body?.about || req.body;
    if (!payload || typeof payload !== 'object') {
      return res.status(400).json({ success: false, message: 'Invalid about payload' });
    }
    const merged = { ...DEFAULT_ABOUT_SETTINGS, ...payload };
    await db.execute(
      `INSERT INTO site_settings (setting_key, setting_group, setting_value, updated_by)
       VALUES ('about_page', 'pages', ?, ?)
       ON DUPLICATE KEY UPDATE
         setting_group = 'pages',
         setting_value = VALUES(setting_value),
         updated_by = VALUES(updated_by)`,
      [JSON.stringify(merged), req.admin.id]
    );
    res.json({ success: true, about: merged, message: 'About Us settings saved successfully' });
  } catch (error) {
    next(error);
  }
});

export default router;
