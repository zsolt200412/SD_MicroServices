const express = require('express');
const axios = require('axios');
const app = express();

const PORT = process.env.PORT || 3000;
const SERVICE_NAME = 'API Gateway';
const MOVIE_SERVICE_URL = 'http://localhost:3001';
const RECOMMENDATION_SERVICE_URL = 'http://localhost:3002';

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
    message: 'Welcome to API Gateway',
    service: SERVICE_NAME,
    version: '1.0.0',
    healthCheck: 'GET /health',
    endpoints: {
      movies: 'GET /api/movies/:id',
      servicesHealth: 'GET /api/services/health'
    },
    timestamp: res.locals.requestTimestamp
  });
});

// Proxy endpoint: GET /api/movies/:id
app.get('/api/movies/:id', async (req, res) => {
  const movieId = req.params.id;
  
  console.log(`[${res.locals.requestTimestamp}] Gateway: Proxying request for movie ${movieId} to Movie Service`);
  
  try {
    const movieServiceResponse = await axios.get(
      `${MOVIE_SERVICE_URL}/movies/${movieId}`,
      { timeout: 5000 }
    );
    
    console.log(`[${res.locals.requestTimestamp}] Gateway: Received response from Movie Service (status: ${movieServiceResponse.status})`);
    
    return res.status(movieServiceResponse.status).json({
      gateway_timestamp: res.locals.requestTimestamp,
      data: movieServiceResponse.data
    });
    
  } catch (error) {
    const timestamp = res.locals.requestTimestamp;
    
    // Handle different error types
    if (error.code === 'ECONNREFUSED') {
      console.error(`[${timestamp}] Gateway Error: Movie Service is unavailable (connection refused)`);
      return res.status(503).json({
        status: 'error',
        error: 'Service Unavailable',
        message: 'Movie Service is currently unavailable',
        timestamp: timestamp
      });
    }
    
    if (error.response) {
      // Movie Service returned an error response
      console.error(`[${timestamp}] Gateway: Movie Service returned status ${error.response.status}`);
      return res.status(error.response.status).json({
        gateway_timestamp: timestamp,
        data: error.response.data
      });
    }
    
    if (error.code === 'ECONNABORTED') {
      console.error(`[${timestamp}] Gateway Error: Request to Movie Service timed out`);
      return res.status(504).json({
        status: 'error',
        error: 'Gateway Timeout',
        message: 'Movie Service did not respond in time',
        timestamp: timestamp
      });
    }
    
    // Generic error
    console.error(`[${timestamp}] Gateway Error: ${error.message}`);
    return res.status(502).json({
      status: 'error',
      error: 'Bad Gateway',
      message: error.message,
      timestamp: timestamp
    });
  }
});

// Health check for downstream services
app.get('/api/services/health', async (req, res) => {
  const timestamp = res.locals.requestTimestamp;
  const services = {};
  
  console.log(`[${timestamp}] Gateway: Checking health of downstream services`);
  
  try {
    const movieServiceHealth = await axios.get(`${MOVIE_SERVICE_URL}/health`, { timeout: 2000 });
    services.movieService = {
      status: 'up',
      timestamp: movieServiceHealth.data.timestamp
    };
  } catch (error) {
    services.movieService = {
      status: 'down',
      error: error.message
    };
  }
  
  try {
    const recServiceHealth = await axios.get(`${RECOMMENDATION_SERVICE_URL}/health`, { timeout: 2000 });
    services.recommendationService = {
      status: 'up',
      timestamp: recServiceHealth.data.timestamp
    };
  } catch (error) {
    services.recommendationService = {
      status: 'down',
      error: error.message
    };
  }
  
  res.status(200).json({
    gateway: 'healthy',
    timestamp: timestamp,
    services: services
  });
});

// Error handling middleware
app.use((err, req, res, next) => {
  const timestamp = res.locals.requestTimestamp || new Date().toISOString();
  console.error(`[${timestamp}] Gateway Error: ${err.message}`);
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
  console.log(`Services health: http://localhost:${PORT}/api/services/health`);
  console.log(`Movies proxy: http://localhost:${PORT}/api/movies/:id`);
  console.log(`Forwarding to Movie Service: ${MOVIE_SERVICE_URL}`);
  console.log(`Forwarding to Recommendation Service: ${RECOMMENDATION_SERVICE_URL}`);
  console.log(`==============================================\n`);
});
