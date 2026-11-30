
import 'dotenv/config';

import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';

import db from '../config/database.js';

const COOKIE_NAME = 'skytracker_admin';
const TOKEN_LIFETIME = 8 * 60 * 60 * 1000;

function cookieOptions() {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'strict',
    maxAge: TOKEN_LIFETIME,
    path: '/'
  };
}

// =================================
// ADMIN LOGIN
// =================================

export async function login(req, res, next) {
  try {
    const email = req.body.email?.trim().toLowerCase();
    const password = req.body.password;

    if (
      typeof email !== 'string' ||
      typeof password !== 'string' ||
      !email ||
      !password
    ) {
      return res.status(400).json({
        success: false,
        message: 'Email and password are required'
      });
    }

    const [rows] = await db.execute(
      `SELECT id, name, email, password_hash, role, is_active
       FROM admin_users
       WHERE email = ?
       LIMIT 1`,
      [email]
    );

    const admin = rows[0];

    if (
      !admin ||
      !admin.is_active ||
      !(await bcrypt.compare(password, admin.password_hash))
    ) {
      return res.status(401).json({
        success: false,
        message: 'Invalid email or password'
      });
    }

    if (!process.env.JWT_SECRET) {
      throw new Error('JWT_SECRET is not configured');
    }

    const token = jwt.sign(
      {},
      process.env.JWT_SECRET,
      {
        subject: String(admin.id),
        expiresIn: process.env.JWT_EXPIRES_IN || '8h',
        issuer: 'skytracker-api',
        audience: 'skytracker-admin'
      }
    );

    await db.execute(
      'UPDATE admin_users SET last_login_at = NOW() WHERE id = ?',
      [admin.id]
    );

    res.cookie(COOKIE_NAME, token, cookieOptions());

    return res.status(200).json({
      success: true,
      message: 'Login successful',
      admin: {
        id: admin.id,
        name: admin.name,
        email: admin.email,
        role: admin.role
      }
    });

  } catch (error) {
    next(error);
  }
}

// =================================
// ADMIN LOGOUT
// =================================

export function logout(req, res) {
  res.clearCookie(COOKIE_NAME, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'strict',
    path: '/'
  });

  return res.status(200).json({
    success: true,
    message: 'Logout successful'
  });
}

// =================================
// CURRENT ADMIN PROFILE
// =================================

export function getMe(req, res) {
  return res.status(200).json({
    success: true,
    admin: req.admin
  });
}
