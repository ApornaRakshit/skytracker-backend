
import express from 'express';
import db from '../config/database.js';

const router = express.Router();

// Express server health check
router.get('/health', (req, res) => {
  res.status(200).json({
    success: true,
    message: 'Sky Tracker API is running'
  });
});

// MySQL database health check
router.get('/health/db', async (req, res) => {
  try {
    const [rows] = await db.query('SELECT 1 AS result');

    res.status(200).json({
      success: true,
      message: 'MySQL connected successfully',
      database: process.env.DB_NAME,
      result: rows[0].result
    });

  } catch (error) {
    console.error('Database error:', error.message);

    res.status(503).json({
      success: false,
      message: 'MySQL connection failed'
    });
  }
});

// Important: Default export
export default router;
