
import 'dotenv/config';

import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';

import path from 'path';
import { fileURLToPath } from 'url';

// Routes
import healthRoutes from './routes/health.routes.js';
import authRoutes from './routes/auth.routes.js';
import dashboardRoutes from './routes/dashboard.routes.js';
import publicRoutes from './routes/public.routes.js';
import settingsRoutes from './routes/settings.routes.js';
import seoRoutes from './routes/seo.routes.js';
import db from './config/database.js';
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

// =================================
// INITIAL CONFIGURATION
// =================================

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();

const PORT = process.env.PORT || 5000;

// =================================
// JWT CONFIGURATION VALIDATION
// =================================

if (!process.env.JWT_SECRET) {
  throw new Error('JWT_SECRET is missing from .env');
}

// =================================
// CORS CONFIGURATION
// =================================

const allowedOrigins = [
  'https://aiworkspace.center',
  'https://www.aiworkspace.center',
  'http://localhost:5173',
  'http://localhost:5174',

  ...(process.env.FRONTEND_URL || '')
    .split(',')
    .map(origin => origin.trim())
    .filter(Boolean)
];

const corsOptions = {
  origin: (origin, callback) => {
    if (!origin || allowedOrigins.includes(origin)) {
      return callback(null, true);
    }

    console.error('Blocked CORS Origin:', origin);

    return callback(
      new Error(`CORS blocked: ${origin}`)
    );
  },

  credentials: true,

  methods: [
    'GET',
    'POST',
    'PUT',
    'PATCH',
    'DELETE',
    'OPTIONS'
  ],

  allowedHeaders: [
    'Content-Type',
    'Authorization'
  ],

  optionsSuccessStatus: 204
};

// =================================
// SECURITY MIDDLEWARE
// =================================

app.use(
  helmet({
    crossOriginResourcePolicy: {
      policy: 'cross-origin'
    }
  })
);

// =================================
// CORS MIDDLEWARE
// =================================

app.use(cors(corsOptions));

// Explicit OPTIONS preflight handling
app.options(/.*/, cors(corsOptions));

// =================================
// BODY PARSING
// =================================

app.use(
  express.json({
    limit: '1mb'
  })
);

app.use(
  express.urlencoded({
    extended: true
  })
);

// =================================
// COOKIE PARSER
// =================================

app.use(cookieParser());

// =================================
// ROOT API
// =================================

app.get('/', (req, res) => {
  res.status(200).json({
    success: true,
    message: 'Welcome to AI Workspace Center Backend API',
    status: 'running'
  });
});

// =================================
// STATIC FILES
// =================================

// Uploaded media
app.use(
  '/uploads',
  express.static(UPLOADS_DIR)
);

// Homepage default assets
app.use(
  '/assets/homepage-defaults',
  express.static(
    path.resolve(
      __dirname,
      '../public/homepage-defaults'
    )
  )
);

// About default assets
app.use(
  '/assets/about-defaults',
  express.static(
    path.resolve(
      __dirname,
      '../public/about-defaults'
    )
  )
);

// =================================
// API ROUTES
// =================================

// Health
app.use('/api', healthRoutes);

// Public website
app.use('/api/public', publicRoutes);

// Authentication
app.use('/api/auth', authRoutes);

// Admin dashboard
app.use('/api/admin/dashboard', dashboardRoutes);

// Admin settings
app.use('/api/admin/settings', settingsRoutes);
app.use('/api/admin/seo', seoRoutes);

// Public dynamic sitemap.xml
app.get('/sitemap.xml', async (req, res, next) => {
  try {
    const siteUrl = (process.env.FRONTEND_URL || `${req.protocol}://${req.get('host')}`).split(',')[0].trim().replace(/\/$/, '');
    const [settingsRows] = await db.execute("SELECT setting_value FROM site_settings WHERE setting_key = 'seo_pages'");
    let seoPages = {};
    if (settingsRows[0]?.setting_value) {
      try {
        seoPages = typeof settingsRows[0].setting_value === 'string' ? JSON.parse(settingsRows[0].setting_value) : settingsRows[0].setting_value;
      } catch {
        seoPages = {};
      }
    }

    const [dbPages] = await db.execute("SELECT slug, updated_at FROM pages WHERE status = 'published'");
    const urls = [
      { loc: `${siteUrl}/`, path: '/', lastmod: null },
      { loc: `${siteUrl}/about`, path: '/about', lastmod: null },
      { loc: `${siteUrl}/clients`, path: '/clients', lastmod: null },
      { loc: `${siteUrl}/contact`, path: '/contact', lastmod: null },
      ...dbPages.map((p) => {
        const path = p.slug === 'home' ? '/' : `/${p.slug}`;
        return {
          loc: `${siteUrl}${path}`,
          path,
          lastmod: p.updated_at ? new Date(p.updated_at).toISOString().split('T')[0] : null
        };
      })
    ].filter((u) => !seoPages[u.path]?.noindex);

    const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls
      .map((u) => `  <url>\n    <loc>${u.loc}</loc>${u.lastmod ? `\n    <lastmod>${u.lastmod}</lastmod>` : ''}\n  </url>`)
      .join('\n')}\n</urlset>`;

    res.header('Content-Type', 'application/xml');
    res.send(xml);
  } catch (error) {
    next(error);
  }
});

// Public dynamic robots.txt
app.get('/robots.txt', async (req, res, next) => {
  try {
    const siteUrl = (process.env.FRONTEND_URL || `${req.protocol}://${req.get('host')}`).split(',')[0].trim().replace(/\/$/, '');
    const [rows] = await db.execute("SELECT setting_value FROM site_settings WHERE setting_key = 'seo_robots'");
    let robotsTxt = 'User-agent: *\nAllow: /\nDisallow: /admin/\n';
    if (rows[0]?.setting_value) {
      try {
        const parsed = typeof rows[0].setting_value === 'string' ? JSON.parse(rows[0].setting_value) : rows[0].setting_value;
        if (typeof parsed === 'string' && parsed.trim()) robotsTxt = parsed;
      } catch {
        if (typeof rows[0].setting_value === 'string' && rows[0].setting_value.trim()) {
          robotsTxt = rows[0].setting_value;
        }
      }
    }
    if (!robotsTxt.toLowerCase().includes('sitemap:')) {
      robotsTxt = `${robotsTxt.trimEnd()}\nSitemap: ${siteUrl}/sitemap.xml\n`;
    }
    res.header('Content-Type', 'text/plain');
    res.send(robotsTxt);
  } catch (error) {
    next(error);
  }
});

// About page
app.use('/api', aboutRoutes);

// Pages manager
app.use('/api/admin/pages', pagesRoutes);

// Clients manager
app.use('/api/admin/clients', clientsRoutes);

// Contact messages
app.use('/api/admin/messages', messagesRoutes);

// Media library
app.use('/api/admin/media', mediaRoutes);

// Admin users
app.use('/api/admin/users', usersRoutes);

// System management
app.use('/api/admin/system', systemRoutes);

// Homepage manager
app.use('/api', homepageRoutes);

// Navigation manager
app.use('/api', navigationRoutes);

// =================================
// 404 HANDLER
// =================================

app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: 'API route not found',
    path: req.originalUrl
  });
});

// =================================
// GLOBAL ERROR HANDLER
// =================================

app.use((error, req, res, next) => {
  console.error('Server error:', error.message);

  // CORS errors
  if (error.message.startsWith('CORS blocked:')) {
    return res.status(403).json({
      success: false,
      message: 'Origin not allowed by CORS policy'
    });
  }

  // JSON parsing errors
  if (
    error instanceof SyntaxError &&
    error.status === 400 &&
    'body' in error
  ) {
    return res.status(400).json({
      success: false,
      message: 'Invalid JSON request body'
    });
  }

  res.status(error.status || 500).json({
    success: false,
    message:
      error.status && error.status < 500
        ? error.message
        : 'Internal server error'
  });
});

// =================================
// START SERVER
// =================================

const server = app.listen(PORT, () => {
  console.log('====================================');
  console.log('AI WORKSPACE CENTER BACKEND');
  console.log('====================================');

  console.log(`Server: http://localhost:${PORT}`);
  console.log(`Health: http://localhost:${PORT}/api/health`);

  console.log(
    `Login: http://localhost:${PORT}/api/auth/login`
  );

  console.log(
    `Dashboard: http://localhost:${PORT}/api/admin/dashboard/stats`
  );

  console.log('------------------------------------');
  console.log('Allowed Frontend Origins:');

  allowedOrigins.forEach(origin => {
    console.log(`- ${origin}`);
  });

  console.log('------------------------------------');
  console.log('Server Status: RUNNING');
  console.log('====================================');
});

server.on('error', (err) => {
  console.error('Server error:', err);
});

server.on('close', () => {
  console.log('Server closed');
});

process.on('beforeExit', (code) => {
  console.log('Process beforeExit with code:', code);
});
