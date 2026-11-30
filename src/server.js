
import 'dotenv/config';

import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';

// Routes
import healthRoutes from './routes/health.routes.js';
import authRoutes from './routes/auth.routes.js';
import dashboardRoutes from './routes/dashboard.routes.js';
import publicRoutes from './routes/public.routes.js';
import settingsRoutes from './routes/settings.routes.js';
import pagesRoutes from './routes/pages.routes.js';
import clientsRoutes from './routes/clients.routes.js';
import messagesRoutes from './routes/messages.routes.js';
import mediaRoutes from './routes/media.routes.js';
import usersRoutes from './routes/users.routes.js';
import systemRoutes from './routes/system.routes.js';
import homepageRoutes from './routes/homepage.routes.js';
import aboutRoutes from './routes/about.routes.js';
import navigationRoutes from './routes/navigation.routes.js';
import { UPLOADS_DIR } from './middleware/upload.js';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();

const PORT = process.env.PORT || 5000;

// Validate JWT configuration
if (!process.env.JWT_SECRET) {
  throw new Error('JWT_SECRET is missing from .env');
}

// Allowed frontend origins
const allowedOrigins = (
  process.env.FRONTEND_URL ||
  'http://skytracker.com,http://localhost:5174'
)
  .split(',')
  .map(origin => origin.trim());

// Security middleware
app.use(helmet({
  crossOriginResourcePolicy: { policy: 'cross-origin' }
}));

app.use(cors({
  origin: (origin, callback) => {
    if (!origin || allowedOrigins.includes(origin)) {
      return callback(null, true);
    }

    return callback(new Error('CORS origin not allowed'));
  },
  credentials: true
}));

// Body parsing
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true }));

// Cookie parsing
app.use(cookieParser());

// Root API
app.get('/', (req, res) => {
  res.json({
    success: true,
    message: 'Welcome to Sky Tracker Backend API'
  });
});

// Static uploads & homepage/about defaults
app.use('/uploads', express.static(UPLOADS_DIR));
app.use(
  '/assets/homepage-defaults',
  express.static(path.resolve(__dirname, '../public/homepage-defaults'))
);
app.use(
  '/assets/about-defaults',
  express.static(path.resolve(__dirname, '../public/about-defaults'))
);

// =================================
// API ROUTES
// =================================

app.use('/api', healthRoutes);

app.use('/api/public', publicRoutes);

app.use('/api/auth', authRoutes);

app.use('/api/admin/dashboard', dashboardRoutes);
app.use('/api/admin/settings', settingsRoutes);
app.use('/api', aboutRoutes);
app.use('/api/admin/pages', pagesRoutes);
app.use('/api/admin/clients', clientsRoutes);
app.use('/api/admin/messages', messagesRoutes);
app.use('/api/admin/media', mediaRoutes);
app.use('/api/admin/users', usersRoutes);
app.use('/api/admin/system', systemRoutes);
app.use('/api', homepageRoutes);
app.use('/api', navigationRoutes);

// =================================
// 404 HANDLER
// Keep this AFTER all API routes
// =================================

app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: 'API route not found'
  });
});

// =================================
// GLOBAL ERROR HANDLER
// =================================

app.use((error, req, res, next) => {
  console.error('Server error:', error.message);

  res.status(500).json({
    success: false,
    message: 'Internal server error'
  });
});

// =================================
// START SERVER
// =================================

app.listen(PORT, () => {
  console.log('================================');
  console.log('SKY TRACKER BACKEND');
  console.log('================================');
  console.log(`Server: http://localhost:${PORT}`);
  console.log(`Health: http://localhost:${PORT}/api/health`);
  console.log(`Login: http://localhost:${PORT}/api/auth/login`);
  console.log(`Dashboard: http://localhost:${PORT}/api/admin/dashboard/stats`);
  console.log('================================');
});
