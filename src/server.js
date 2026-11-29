
import 'dotenv/config';

import express from 'express';
import cors from 'cors';
import helmet from 'helmet';

import healthRoutes from './routes/health.routes.js';

const app = express();

const PORT = process.env.PORT || 5000;

// Middleware
app.use(helmet());

app.use(cors({
  origin: [
    'http://localhost:5173',
    'http://localhost:5174'
  ],
  credentials: true
}));

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Root route
app.get('/', (req, res) => {
  res.json({
    success: true,
    message: 'Welcome to Sky Tracker Backend API'
  });
});

// Health routes
app.use('/api', healthRoutes);

// 404 handler
app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: 'API route not found'
  });
});

// Error handler
app.use((err, req, res, next) => {
  console.error(err.message);

  res.status(500).json({
    success: false,
    message: 'Internal server error'
  });
});

// IMPORTANT: Start Express Server
app.listen(PORT, () => {
  console.log('================================');
  console.log('SKY TRACKER BACKEND STARTED');
  console.log('================================');
  console.log(`Server: http://localhost:${PORT}`);
  console.log(`API: http://localhost:${PORT}/api/health`);
  console.log('================================');
});
