
import 'dotenv/config';

import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';

import db from '../config/database.js';
import { getMailConfig, sendPasswordResetEmail } from '../utils/mailer.js';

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

export async function getForgotPasswordMode(req, res, next) {
  try {
    const mail = await getMailConfig();
    const smtpEnabled = Number(mail?.smtp_enabled) === 1 ? 1 : 0;
    res.json({ success: true, smtpEnabled });
  } catch (error) {
    next(error);
  }
}

export async function forgotPassword(req, res, next) {
  try {
    const { email, newPassword, confirmPassword } = req.body;
    const cleanEmail = email?.trim();
    if (!cleanEmail) {
      return res.status(400).json({ success: false, message: 'Email is required' });
    }

    const [rows] = await db.execute(
      'SELECT id, email FROM admin_users WHERE email = ? LIMIT 1',
      [cleanEmail]
    );
    if (!rows.length) {
      return res.status(404).json({ success: false, message: 'No admin account found with this email' });
    }

    const mail = await getMailConfig();
    const smtpEnabled = Number(mail?.smtp_enabled) === 1 ? 1 : 0;

    if (smtpEnabled === 0) {
      if (!newPassword || newPassword.length < 6) {
        return res.status(400).json({ success: false, message: 'Password must be at least 6 characters' });
      }
      if (newPassword !== confirmPassword) {
        return res.status(400).json({ success: false, message: 'Passwords do not match' });
      }
      const hash = await bcrypt.hash(newPassword, 10);
      await db.execute('UPDATE admin_users SET password_hash = ? WHERE id = ?', [hash, rows[0].id]);
      return res.json({ success: true, message: 'Password updated successfully. You can now log in.' });
    }

    const token = jwt.sign(
      { id: rows[0].id, email: rows[0].email, purpose: 'password_reset' },
      process.env.JWT_SECRET,
      { expiresIn: '15m' }
    );
    const origin = req.headers.origin || process.env.FRONTEND_URL || 'http://localhost:5174';
    const resetUrl = `${origin.replace(/\/+$/, '')}/admin/login?reset_token=${encodeURIComponent(token)}`;
    await sendPasswordResetEmail({ to: rows[0].email, resetUrl });

    return res.json({
      success: true,
      message: 'Password reset link has been sent to your email.'
    });
  } catch (error) {
    next(error);
  }
}

export async function resetPassword(req, res, next) {
  try {
    const { token, newPassword, confirmPassword } = req.body;
    if (!token) {
      return res.status(400).json({ success: false, message: 'Reset token is required' });
    }
    if (!newPassword || newPassword.length < 6) {
      return res.status(400).json({ success: false, message: 'Password must be at least 6 characters' });
    }
    if (newPassword !== confirmPassword) {
      return res.status(400).json({ success: false, message: 'Passwords do not match' });
    }

    let decoded;
    try {
      decoded = jwt.verify(token, process.env.JWT_SECRET);
    } catch {
      return res.status(400).json({ success: false, message: 'Invalid or expired reset link' });
    }
    if (decoded.purpose !== 'password_reset') {
      return res.status(400).json({ success: false, message: 'Invalid reset token' });
    }

    const hash = await bcrypt.hash(newPassword, 10);
    await db.execute('UPDATE admin_users SET password_hash = ? WHERE id = ?', [hash, decoded.id]);
    res.json({ success: true, message: 'Password has been reset successfully. You can now log in.' });
  } catch (error) {
    next(error);
  }
}
