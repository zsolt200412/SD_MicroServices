const express = require('express');
const app = express();

const PORT = process.env.PORT || 3002;
const SERVICE_NAME = 'Recommendation Service';

// dataset: movieId -> [recommended movieIds]
const recommendationsData = {
  1: [2, 3, 5],
  2: [1, 4],
  3: [1, 5, 6],
  4: [2, 7],
  5: [1, 3, 8],
  6: [3, 9],
  7: [4, 10],
  8: [5, 11],
  9: [6, 12],
  10: [7, 13]
};

// Middleware
app.use(express.json());

// Request logging middleware
app.use((req, res, next) => {
  const requestTimestamp = new Date().toISOString();
  const method = req.method;
  const path = req.path;
  
  console.log(`[${requestTimestamp}] ${method} ${path}`);
  
  // Attach timestamp to response
  res.locals.requestTimestamp = requestTimestamp;
  
  next();
});

// Health check endpoint
app.get('/health', (req, res) => {
  res.status(200).json({
    status: 'healthy',
    service: SERVICE_NAME,
    timestamp: res.locals.requestTimestamp,
    port: PORT
  });
});

// Basic info endpoint
app.get('/', (req, res) => {
  res.status(200).json({
    message: 'Welcome to Recommendation Service',
    service: SERVICE_NAME,
    version: '1.0.0',
    healthCheck: 'GET /health',
    endpoints: {
      recommendations: 'GET /recommendations/:movieId'
    },
    timestamp: res.locals.requestTimestamp
  });
});

// Get recommendations for a specific movie
app.get('/recommendations/:movieId', (req, res) => {
  const movieId = parseInt(req.params.movieId, 10);
  
  // Validate movieId
  if (isNaN(movieId) || movieId < 1) {
    console.log(`[${res.locals.requestTimestamp}] Invalid movie ID: ${req.params.movieId}`);
    return res.status(400).json({
      status: 'error',
      error: 'Invalid movie ID',
      message: 'Movie ID must be a positive integer',
      timestamp: res.locals.requestTimestamp
    });
  }
  
  // Check if movie exists in dataset
  if (!recommendationsData.hasOwnProperty(movieId)) {
    console.log(`[${res.locals.requestTimestamp}] Movie ID not found: ${movieId}`);
    return res.status(404).json({
      status: 'not_found',
      error: 'No recommendations',
      message: `Movie ID ${movieId} not found in dataset`,
      timestamp: res.locals.requestTimestamp
    });
  }
  
  const recommendations = recommendationsData[movieId];
  
  console.log(`[${res.locals.requestTimestamp}] Returning ${recommendations.length} recommendations for movie ${movieId}`);
  
  res.status(200).json({
    status: 'success',
    movieId: movieId,
    recommendations: recommendations,
    count: recommendations.length,
    timestamp: res.locals.requestTimestamp
  });
});

// Error handling middleware
app.use((err, req, res, next) => {
  const timestamp = res.locals.requestTimestamp || new Date().toISOString();
  console.error(`[${timestamp}] Error: ${err.message}`);
  console.error(err.stack);
  
  res.status(500).json({
    status: 'error',
    error: 'Internal Server Error',
    message: err.message,
    timestamp: timestamp
  });
});

// 404 handler
app.use((req, res) => {
  const timestamp = res.locals.requestTimestamp || new Date().toISOString();
  console.log(`[${timestamp}] 404 - Route not found: ${req.method} ${req.path}`);
  
  res.status(404).json({
    status: 'error',
    error: 'Not Found',
    message: 'The requested endpoint does not exist',
    timestamp: timestamp
  });
});

// Start server
app.listen(PORT, () => {
  console.log(`\n==============================================`);
  console.log(`${SERVICE_NAME} listening on port ${PORT}`);
  console.log(`Health check: http://localhost:${PORT}/health`);
  console.log(`Recommendations: http://localhost:${PORT}/recommendations/:movieId`);
  console.log(`==============================================\n`);
});
