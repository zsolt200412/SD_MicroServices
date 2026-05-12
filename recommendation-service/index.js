const express = require('express');
const app = express();

const PORT = process.env.PORT || 3002;
const SERVICE_NAME = 'Recommendation Service';
const CHAOS_MODE = process.env.CHAOS_MODE === 'true';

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

// Helper function for sleep
const sleep = (ms) => new Promise(resolve => setTimeout(resolve, ms));

// Helper function to get random delay between min and max milliseconds
const getRandomDelay = (min, max) => {
  return Math.floor(Math.random() * (max - min + 1)) + min;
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

// Chaos mode middleware
app.use((req, res, next) => {
  if (!CHAOS_MODE) {
    return next();
  }
  
  const timestamp = res.locals.requestTimestamp;
  
  // Failure probability: 30%
  const failureProbability = Math.random();
  if (failureProbability < 0.30) {
    console.error(`[${timestamp}] CHAOS MODE: Simulating 503 failure`);
    return res.status(503).json({
      status: 'error',
      error: 'Service Unavailable',
      message: 'Recommendation Service temporarily unavailable (chaos mode)',
      timestamp: timestamp,
      chaosMode: true
    });
  }
  
  // Delay probability: 40%
  const delayProbability = Math.random();
  if (delayProbability < 0.40) {
    const delayMs = getRandomDelay(3000, 10000);
    console.warn(`[${timestamp}] CHAOS MODE: Simulating latency spike of ${delayMs}ms`);
    
    return sleep(delayMs).then(() => {
      console.warn(`[${timestamp}] CHAOS MODE: Latency spike complete, processing request`);
      next();
    });
  }
  
  next();
});

// Health check endpoint
app.get('/health', (req, res) => {
  res.status(200).json({
    status: 'healthy',
    service: SERVICE_NAME,
    timestamp: res.locals.requestTimestamp,
    port: PORT,
    chaosMode: CHAOS_MODE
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
    timestamp: res.locals.requestTimestamp,
    chaosMode: CHAOS_MODE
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
    timestamp: res.locals.requestTimestamp,
    chaosMode: CHAOS_MODE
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
  if (CHAOS_MODE) {
    console.log(`\nCHAOS MODE ENABLED`);
    console.log(`- 30% probability of 503 errors`);
    console.log(`- 40% probability of 3-10 second delays`);
  }
  console.log(`==============================================\n`);
});
