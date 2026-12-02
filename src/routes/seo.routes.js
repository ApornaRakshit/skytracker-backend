import express from 'express';
import db from '../config/database.js';
import requireAdmin from '../middleware/requireAdmin.js';

const router = express.Router();
router.use(requireAdmin);

const DEFAULT_ROBOTS = `User-agent: *\nAllow: /\nDisallow: /admin/\n`;

const BUILTIN_PAGES = [
  { id: 'builtin-home', title: 'Home Page', slug: '', path: '/', type: 'Home', status: 'published' },
  { id: 'builtin-about', title: 'About Us', slug: 'about', path: '/about', type: 'About', status: 'published' },
  { id: 'builtin-clients', title: 'Clients', slug: 'clients', path: '/clients', type: 'Clients', status: 'published' },
  { id: 'builtin-contact', title: 'Contact Us', slug: 'contact', path: '/contact', type: 'Contact', status: 'published' }
];

async function getSeoSettingsMap() {
  const [rows] = await db.execute(
    "SELECT setting_key, setting_value FROM site_settings WHERE setting_key IN ('seo_global', 'seo_pages', 'seo_robots', 'general', 'social')"
  );
  const map = {};
  for (const row of rows) {
    try {
      map[row.setting_key] = typeof row.setting_value === 'string' ? JSON.parse(row.setting_value) : row.setting_value;
    } catch {
      map[row.setting_key] = row.setting_value;
    }
  }
  return map;
}

// GET /api/admin/seo - Get all SEO settings, pages, and diagnostics
router.get('/', async (req, res, next) => {
  try {
    const settingsMap = await getSeoSettingsMap();
    const [dbPages] = await db.execute(
      'SELECT id, title, slug, status, updated_at FROM pages ORDER BY id DESC'
    );

    const customPages = dbPages.map((p) => ({
      id: `page-${p.id}`,
      db_id: p.id,
      title: p.title,
      slug: p.slug,
      path: `/${p.slug === 'home' ? '' : p.slug}`,
      type: 'Custom',
      status: p.status || 'draft',
      updated_at: p.updated_at
    }));

    const builtinPaths = new Set(BUILTIN_PAGES.map((p) => p.path));
    const uniqueCustomPages = customPages.filter((p) => !builtinPaths.has(p.path));
    const allPages = [...BUILTIN_PAGES, ...uniqueCustomPages];
    const seoGlobal = settingsMap.seo_global || {};
    const seoPages = settingsMap.seo_pages || {};
    const seoRobots = typeof settingsMap.seo_robots === 'string' ? settingsMap.seo_robots : DEFAULT_ROBOTS;

    res.json({
      success: true,
      seo_global: seoGlobal,
      seo_pages: seoPages,
      seo_robots: seoRobots,
      general: settingsMap.general || {},
      social: settingsMap.social || {},
      pages: allPages
    });
  } catch (error) {
    next(error);
  }
});

// PUT /api/admin/seo - Save SEO settings
router.put('/', async (req, res, next) => {
  try {
    const { seo_global, seo_pages, seo_robots } = req.body;
    const entries = [];
    if (seo_global !== undefined) entries.push(['seo_global', seo_global]);
    if (seo_pages !== undefined) entries.push(['seo_pages', seo_pages]);
    if (seo_robots !== undefined) entries.push(['seo_robots', seo_robots]);

    for (const [key, value] of entries) {
      await db.execute(
        `INSERT INTO site_settings (setting_key, setting_group, setting_value, updated_by)
         VALUES (?, 'seo', ?, ?)
         ON DUPLICATE KEY UPDATE
           setting_group = VALUES(setting_group),
           setting_value = VALUES(setting_value),
           updated_by = VALUES(updated_by)`,
        [key, JSON.stringify(value), req.admin.id]
      );
    }

    res.json({ success: true, message: 'SEO settings saved successfully' });
  } catch (error) {
    next(error);
  }
});

export default router;
