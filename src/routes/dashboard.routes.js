import express from 'express';
import db from '../config/database.js';
import requireAdmin from '../middleware/requireAdmin.js';

const router = express.Router();

// GET: Dashboard Statistics
router.get('/stats', requireAdmin, async (req, res, next) => {
  try {
    const [rows] = await db.execute(`
      SELECT
        (SELECT COUNT(*) FROM pages) AS totalPages,
        (SELECT COUNT(*) FROM pages WHERE status = 'published') AS publishedPages,
        (SELECT COUNT(*) FROM pages WHERE status = 'draft') AS draftPages,
        (SELECT COUNT(*) FROM clients WHERE is_active = TRUE) AS totalClients,
        (SELECT COUNT(*) FROM contact_messages) AS totalMessages,
        (SELECT COUNT(*) FROM contact_messages WHERE status = 'unread') AS unreadMessages,
        (SELECT COUNT(*) FROM admin_users WHERE is_active = TRUE) AS totalUsers
    `);

    const [activities] = await db.execute(`
      SELECT al.id, al.action, al.entity_type, al.created_at, au.name AS admin_name
      FROM activity_logs al
      LEFT JOIN admin_users au ON au.id = al.admin_user_id
      ORDER BY al.created_at DESC
      LIMIT 6
    `);

    const result = rows[0];

    res.status(200).json({
      success: true,
      message: 'Dashboard statistics loaded successfully',
      stats: {
        totalPages: Number(result.totalPages),
        publishedPages: Number(result.publishedPages),
        draftPages: Number(result.draftPages),
        totalClients: Number(result.totalClients),
        totalMessages: Number(result.totalMessages),
        unreadMessages: Number(result.unreadMessages),
        totalUsers: Number(result.totalUsers)
      },
      recentActivities: activities
    });
  } catch (error) {
    next(error);
  }
});

export default router;
