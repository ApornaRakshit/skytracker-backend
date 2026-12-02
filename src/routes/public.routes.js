import express from 'express';
import rateLimit from 'express-rate-limit';
import db from '../config/database.js';
import { sendContactNotification } from '../utils/mailer.js';

const router = express.Router();

const contactLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 5,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: 'Too many messages sent. Please try again after 15 minutes.'
  }
});

// GET /api/public/site - Get all site settings, active navigation, and active clients
router.get('/site', async (req, res, next) => {
  try {
    const [settingsRows] = await db.execute(
      'SELECT setting_key, setting_group, setting_value FROM site_settings'
    );

    const settings = {};
    for (const row of settingsRows) {
      try {
        settings[row.setting_key] =
          typeof row.setting_value === 'string'
            ? JSON.parse(row.setting_value)
            : row.setting_value;
      } catch {
        settings[row.setting_key] = row.setting_value;
      }
    }

    const [navRows] = await db.execute(
      `SELECT id, parent_id, label, url, menu_location, target, sort_order
       FROM navigation_items
       WHERE is_active = 1
       ORDER BY sort_order ASC, id ASC`
    );

    const [clientRows] = await db.execute(
      `SELECT id, name, logo_path, website_url, category, sort_order
       FROM clients
       WHERE is_active = 1
       ORDER BY sort_order ASC, id ASC`
    );

    res.json({
      success: true,
      settings,
      navigation: navRows,
      clients: clientRows
    });
  } catch (error) {
    next(error);
  }
});

// GET /api/public/pages/:slug - Get published page by slug with visible sections
router.get('/pages/:slug', async (req, res, next) => {
  try {
    const { slug } = req.params;
    const [pages] = await db.execute(
      `SELECT id, title, slug, excerpt, meta_title, meta_description, published_at
       FROM pages
       WHERE slug = ? AND status = 'published'
       LIMIT 1`,
      [slug]
    );

    if (!pages.length) {
      return res.status(404).json({
        success: false,
        message: 'Page not found'
      });
    }

    const page = pages[0];
    const [sections] = await db.execute(
      `SELECT id, section_type, section_title, content, sort_order
       FROM page_sections
       WHERE page_id = ? AND is_visible = 1
       ORDER BY sort_order ASC, id ASC`,
      [page.id]
    );

    res.json({
      success: true,
      page: {
        ...page,
        sections: sections.map((s) => ({
          ...s,
          content: typeof s.content === 'string' ? JSON.parse(s.content) : s.content
        }))
      }
    });
  } catch (error) {
    next(error);
  }
});

// POST /api/public/visit - Record public page visitor
router.post('/visit', async (req, res) => {
  try {
    const page = String(req.body?.page || '/').slice(0, 255);
    const ip =
      (req.headers['x-forwarded-for'] || '').toString().split(',')[0].trim() ||
      req.ip ||
      'unknown';
    const ua = String(req.headers['user-agent'] || '').slice(0, 200);
    const cleanIp = ip.replace(/^::ffff:/, '');
    const isLocal = !cleanIp || cleanIp === 'unknown' || cleanIp === '::1' || cleanIp === '127.0.0.1' || cleanIp.startsWith('192.168.') || cleanIp.startsWith('10.');

    let location = isLocal ? 'Localhost' : 'Unknown';
    if (!isLocal) {
      try {
        const geoRes = await fetch(`http://ip-api.com/json/${encodeURIComponent(cleanIp)}?fields=status,country,city,regionName`, {
          signal: AbortSignal.timeout(1500)
        });
        const geo = await geoRes.json();
        if (geo?.status === 'success') {
          location = [geo.city || geo.regionName, geo.country].filter(Boolean).join(', ') || 'Unknown';
        }
      } catch {
        // ignore geo lookup timeout/failure
      }
    }

    const details = JSON.stringify({ page, ip: cleanIp, location, userAgent: ua });

    await db.execute(
      `INSERT INTO activity_logs (admin_user_id, action, entity_type, details)
       VALUES (NULL, 'visitor_visit', 'page', ?)`,
      [details]
    );
    res.json({ success: true });
  } catch {
    res.json({ success: false });
  }
});

// POST /api/public/contact - Submit contact form
router.post('/contact', contactLimiter, async (req, res, next) => {
  try {
    // Honeypot spam check
    if (req.body.website) {
      return res.status(200).json({
        success: true,
        message: 'Your message has been sent successfully'
      });
    }

    const name = req.body.name?.trim();
    const email = req.body.email?.trim();
    const phone = req.body.phone?.trim() || null;
    const message = req.body.message?.trim();

    if (!name || !email || !message) {
      return res.status(400).json({
        success: false,
        message: 'Name, email, and message are required'
      });
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
      return res.status(400).json({
        success: false,
        message: 'Please enter a valid email address'
      });
    }

    const [result] = await db.execute(
      `INSERT INTO contact_messages (name, email, phone, message, status)
       VALUES (?, ?, ?, ?, 'unread')`,
      [name, email, phone, message]
    );

    sendContactNotification({ name, email, message });

    res.status(201).json({
      success: true,
      message: 'Your message has been sent successfully',
      id: result.insertId
    });
  } catch (error) {
    next(error);
  }
});

export default router;
