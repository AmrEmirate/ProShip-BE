import express, { Request, Response } from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import authRoutes from './routes/auth.routes';
import estimationRoutes from './routes/estimation.routes';
import orderRoutes from './routes/order.routes';
import hubRoutes from './routes/hub.routes';
import walletRoutes from './routes/wallet.routes';
import aiDisputeRoutes from './routes/aiDispute.routes';
import { startSlaMonitoringCron } from './cron/slaMonitor';

dotenv.config();

const app = express();
const PORT = process.env.PORT || 5001;

// Middlewares
app.use(
  cors({
    origin: '*',
    credentials: true,
  })
);
app.use(express.json());

// API Health Check
app.get('/api/health', (req: Request, res: Response) => {
  res.json({
    status: 'online',
    system: 'Proship Digital Shipping & Logistics REST API Server',
    version: '3.0.0-final',
    timestamp: new Date().toISOString(),
    features: [
      'Smart Weight Estimation Engine (Tanpa Timbangan)',
      'Multi-Carrier Recommendation Engine (Biteship Integration)',
      'Post-Hub Verification & Webhook Reconciler',
      'Proship E-Wallet Non-Withdrawable Saldo Nasabah & Split Payment',
      'Autonomous AI Complaint & Dispute Resolver Engine (End-to-End AI)',
      'Proactive SLA Breach Monitor Cron Job',
    ],
  });
});

// Route Registrations
app.use('/api/auth', authRoutes);
app.use('/api/estimation', estimationRoutes);
app.use('/api/orders', orderRoutes);
app.use('/api/hub', hubRoutes);
app.use('/api/wallet', walletRoutes);
app.use('/api/ai-dispute', aiDisputeRoutes);

// Global Error Handler
app.use((err: any, req: Request, res: Response, next: any) => {
  console.error('Unhandled Server Error:', err);
  res.status(500).json({
    success: false,
    message: 'Internal Server Error',
    error: err.message,
  });
});

// Start Server & Background Cron
app.listen(PORT, () => {
  console.log(`🚀 [Proship BE] REST API Server berjalan di http://localhost:${PORT}`);
  startSlaMonitoringCron();
});
