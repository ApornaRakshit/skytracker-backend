
import jwt from 'jsonwebtoken';
import db from '../config/database.js';

async function requireAdmin(req, res, next) {
  const token = req.cookies?.skytracker_admin;

  if (!token) {
    return res.status(401).json({
      success: false,
      message: 'Authentication required'
    });
  }

  let decoded;

  try {
    decoded = jwt.verify(
      token,
      process.env.JWT_SECRET,
      {
        issuer: 'skytracker-api',
        audience: 'skytracker-admin'
      }
    );
  } catch {
    return res.status(401).json({
      success: false,
      message: 'Invalid or expired session'
    });
  }

  try {
    const [rows] = await db.execute(
      `SELECT id, name, email, role, is_active
       FROM admin_users
       WHERE id = ?
       LIMIT 1`,
      [decoded.sub]
    );

    if (!rows.length || !rows[0].is_active) {
      return res.status(401).json({
        success: false,
        message: 'Administrator account is inactive'
      });
    }

    req.admin = {
      id: rows[0].id,
      name: rows[0].name,
      email: rows[0].email,
      role: rows[0].role
    };

    next();

  } catch (error) {
    next(error);
  }
}

export default requireAdmin;
