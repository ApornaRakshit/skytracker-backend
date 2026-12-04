import express from 'express';
import sanitizeHtml from 'sanitize-html';
import db from '../config/database.js';
import requireAdmin from '../middleware/requireAdmin.js';

const router = express.Router();
router.use(requireAdmin);

const sanitizeSectionContent = (sec) => {
  const type = sec.section_type || 'rich_text';
  const content = sec.content || {};
  if (type !== 'puck' && typeof content.body === 'string') {
    return {
      ...content,
      body: sanitizeHtml(content.body, {
        allowedTags: sanitizeHtml.defaults.allowedTags.concat([
          'img', 'h1', 'h2', 'h3', 'table', 'thead', 'tbody', 'tr', 'th', 'td'
        ]),
        allowedAttributes: {
          ...sanitizeHtml.defaults.allowedAttributes,
          img: ['src', 'alt', 'title', 'width', 'height'],
          a: ['href', 'name', 'target', 'rel'],
          '*': ['class']
        }
      })
    };
  }
  return content;
};

// GET /api/admin/pages - List all pages
router.get('/', async (req, res, next) => {
  try {
    const [rows] = await db.execute(
      `SELECT p.*, (SELECT COUNT(*) FROM page_sections ps WHERE ps.page_id = p.id) AS section_count
       FROM pages p
       ORDER BY p.updated_at DESC`
    );
    res.json({ success: true, pages: rows });
  } catch (error) {
    next(error);
  }
});

// GET /api/admin/pages/:id - Get single page with sections
router.get('/:id', async (req, res, next) => {
  try {
    const [pages] = await db.execute('SELECT * FROM pages WHERE id = ?', [req.params.id]);
    if (!pages.length) {
      return res.status(404).json({ success: false, message: 'Page not found' });
    }
    const [sections] = await db.execute(
      'SELECT * FROM page_sections WHERE page_id = ? ORDER BY sort_order ASC, id ASC',
      [req.params.id]
    );
    res.json({
      success: true,
      page: {
        ...pages[0],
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

// POST /api/admin/pages - Create page
router.post('/', async (req, res, next) => {
  try {
    const {
      title,
      slug,
      excerpt = '',
      status = 'draft',
      meta_title = '',
      meta_description = '',
      sections = []
    } = req.body;

    if (!title || !slug) {
      return res.status(400).json({ success: false, message: 'Title and slug are required' });
    }

    const cleanSlug = slug
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9-]+/g, '-')
      .replace(/^-|-$/g, '');

    const publishedAt = status === 'published' ? new Date() : null;

    const [result] = await db.execute(
      `INSERT INTO pages (title, slug, excerpt, status, meta_title, meta_description, published_at, created_by, updated_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        title.trim(),
        cleanSlug,
        excerpt,
        status,
        meta_title,
        meta_description,
        publishedAt,
        req.admin.id,
        req.admin.id
      ]
    );

    const pageId = result.insertId;

    for (let i = 0; i < sections.length; i++) {
      const sec = sections[i];
      await db.execute(
        `INSERT INTO page_sections (page_id, section_type, section_title, content, sort_order, is_visible)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [
          pageId,
          sec.section_type || 'rich_text',
          sec.section_title || '',
          JSON.stringify(sanitizeSectionContent(sec)),
          sec.sort_order ?? i,
          sec.is_visible !== false ? 1 : 0
        ]
      );
    }

    res.status(201).json({ success: true, id: pageId, message: 'Page created successfully' });
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ success: false, message: 'A page with this slug already exists' });
    }
    next(error);
  }
});

// PUT /api/admin/pages/:id - Update page and its sections
router.put('/:id', async (req, res, next) => {
  try {
    const {
      title,
      slug,
      excerpt = '',
      status = 'draft',
      meta_title = '',
      meta_description = '',
      sections
    } = req.body;

    const cleanSlug = slug
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9-]+/g, '-')
      .replace(/^-|-$/g, '');

    const [oldRows] = await db.execute('SELECT slug FROM pages WHERE id = ?', [req.params.id]);
    const oldSlug = oldRows[0]?.slug || '';

    const publishedAt = status === 'published' ? new Date() : null;

    await db.execute(
      `UPDATE pages
       SET title = ?, slug = ?, excerpt = ?, status = ?, meta_title = ?, meta_description = ?,
           published_at = COALESCE(published_at, ?), updated_by = ?
       WHERE id = ?`,
      [
        title.trim(),
        cleanSlug,
        excerpt,
        status,
        meta_title,
        meta_description,
        publishedAt,
        req.admin.id,
        req.params.id
      ]
    );

    if (oldSlug && cleanSlug && oldSlug !== cleanSlug) {
      await db.execute('UPDATE navigation_items SET url = ? WHERE url = ?', [`/${cleanSlug}`, `/${oldSlug}`]).catch(() => {});
    }

    if (Array.isArray(sections)) {
      await db.execute('DELETE FROM page_sections WHERE page_id = ?', [req.params.id]);
      for (let i = 0; i < sections.length; i++) {
        const sec = sections[i];
        await db.execute(
          `INSERT INTO page_sections (page_id, section_type, section_title, content, sort_order, is_visible)
           VALUES (?, ?, ?, ?, ?, ?)`,
          [
            req.params.id,
            sec.section_type || 'rich_text',
            sec.section_title || '',
            JSON.stringify(sanitizeSectionContent(sec)),
            sec.sort_order ?? i,
            sec.is_visible !== false ? 1 : 0
          ]
        );
      }
    }

    res.json({ success: true, message: 'Page updated successfully' });
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ success: false, message: 'A page with this slug already exists' });
    }
    next(error);
  }
});

// PATCH /api/admin/pages/:id/status - Toggle publish/draft
router.patch('/:id/status', async (req, res, next) => {
  try {
    const { status } = req.body;
    if (!['draft', 'published'].includes(status)) {
      return res.status(400).json({ success: false, message: 'Invalid status' });
    }
    await db.execute(
      `UPDATE pages
       SET status = ?, published_at = CASE WHEN ? = 'published' THEN COALESCE(published_at, NOW()) ELSE published_at END, updated_by = ?
       WHERE id = ?`,
      [status, status, req.admin.id, req.params.id]
    );
    res.json({ success: true, message: `Page ${status}` });
  } catch (error) {
    next(error);
  }
});

// DELETE /api/admin/pages/:id - Delete page
router.delete('/:id', async (req, res, next) => {
  try {
    await db.execute('DELETE FROM page_sections WHERE page_id = ?', [req.params.id]);
    await db.execute('DELETE FROM pages WHERE id = ?', [req.params.id]);
    res.json({ success: true, message: 'Page deleted successfully' });
  } catch (error) {
    next(error);
  }
});

export default router;
