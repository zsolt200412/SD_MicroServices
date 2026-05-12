const express = require('express');
const app = express();

const PORT = process.env.PORT || 3002;
const SERVICE_NAME = 'Recommendation Service';

// Middleware
app.use(express.json());

// Health check endpoint
app.get('/health', (req, res) => {
  res.json({
    status: 'healthy',
    service: SERVICE_NAME,
    timestamp: new Date().toISOString(),
    port: PORT
  });
});

// Basic info endpoint
app.get('/', (req, res) => {
  res.json({
    message: 'Welcome to Recommendation Service',
    service: SERVICE_NAME,
    version: '1.0.0',
    healthCheck: 'GET /health'
  });
});

// Error handling middleware
app.use((err, req, res, next) => {
  console.error(err.stack);
  res.status(500).json({
    error: 'Internal Server Error',
    message: err.message
  });
});

// 404 handler
app.use((req, res) => {
  res.status(404).json({
    error: 'Not Found',
    message: 'The requested endpoint does not exist'
  });
});

// Start server
app.listen(PORT, () => {
  console.log(`\n==============================================`);
  console.log(`${SERVICE_NAME} listening on port ${PORT}`);
  console.log(`Health check: http://localhost:${PORT}/health`);
  console.log(`==============================================\n`);
});
