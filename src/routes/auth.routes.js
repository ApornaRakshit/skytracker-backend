
import express from 'express';
import { rateLimit } from 'express-rate-limit';

import {
  login,
  logout,
  getMe,
  getForgotPasswordMode,
  forgotPassword,
  resetPassword
} from '../controllers/auth.controller.js';

import requireAdmin from '../middleware/requireAdmin.js';

const router = express.Router();

// Limit repeated login attempts
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: 'Too many login attempts. Please try again later.'
  }
});

// Public login
router.post('/login', loginLimiter, login);

// Forgot / Reset Password
router.get('/forgot-password-mode', getForgotPasswordMode);
router.post('/forgot-password', loginLimiter, forgotPassword);
router.post('/reset-password', loginLimiter, resetPassword);

// Logout
router.post('/logout', logout);

// Protected current-admin profile
router.get('/me', requireAdmin, getMe);

export default router;
