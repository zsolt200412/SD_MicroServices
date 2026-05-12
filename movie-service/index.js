const express = require('express');
const axios = require('axios');
const CircuitBreaker = require('opossum');
const app = express();

const PORT = process.env.PORT || 3001;
const SERVICE_NAME = 'Movie Service';
const RECOMMENDATION_SERVICE_URL = 'http://localhost:3002';
const RECOMMENDATION_TIMEOUT = 1500; 

const FALLBACK_RECOMMENDATIONS = ['Avengers', 'Batman', 'Interstellar'];

// Circuit Breaker Configuration
const CIRCUIT_BREAKER_OPTIONS = {
  timeout: RECOMMENDATION_TIMEOUT,     // Request timeout
  errorThresholdPercentage: 50,         // Open circuit after 50% error rate
  resetTimeout: 30000,                  // Try to recover after 30 seconds (HALF_OPEN state)
  rollingCountTimeout: 10000,           // Track errors over 10 second window
  rollingCountBuckets: 10,              // Number of divisions in rolling count window
  name: 'recommendation-service',
  fallback: () => FALLBACK_RECOMMENDATIONS
};

// Function to call Recommendation Service
async function getRecommendations(movieId) {
  const response = await axios.get(
    `${RECOMMENDATION_SERVICE_URL}/recommendations/${movieId}`,
    { timeout: RECOMMENDATION_TIMEOUT }
  );
  return response.data.recommendations;
}

const breaker = new CircuitBreaker(getRecommendations, CIRCUIT_BREAKER_OPTIONS);

breaker.on('open', () => {
  console.error(`\nCircuit OPEN: Recommendation Service is failing. Requests will be blocked.`);
});

breaker.on('halfOpen', () => {
  console.warn(`\nCircuit HALF_OPEN: Testing Recommendation Service recovery...`);
});

breaker.on('close', () => {
  console.log(`\nCircuit CLOSED: Recommendation Service is healthy again.`);
});

breaker.on('fallback', (result) => {
  console.warn(`\n Circuit Breaker: Using fallback recommendations`);
});

// Hardcoded movie dataset
const moviesData = {
  1: {
    title: 'Inception',
    description: 'A thief enters dreams'
  },
  2: {
    title: 'The Matrix',
    description: 'A hacker discovers reality is a simulation'
  },
  3: {
    title: 'Interstellar',
    description: 'A team of astronauts travel through a wormhole'
  },
  4: {
    title: 'The Dark Knight',
    description: 'Batman faces the Joker in Gotham'
  },
  5: {
    title: 'Pulp Fiction',
    description: 'Multiple stories of crime in Los Angeles'
  },
  6: {
    title: 'Fight Club',
    description: 'An underground fighting ring challenges consumerism'
  },
  7: {
    title: 'Forrest Gump',
    description: 'A man with low IQ accomplishes extraordinary things'
  },
  8: {
    title: 'The Shawshank Redemption',
    description: 'Two prisoners form a strong bond'
  },
  9: {
    title: 'The Godfather',
    description: 'The aging patriarch of an organized crime dynasty'
  },
  10: {
    title: 'Avatar',
    description: 'A paraplegic Marine in an alien world'
  }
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
    message: 'Welcome to Movie Service',
    service: SERVICE_NAME,
    version: '1.0.0',
    healthCheck: 'GET /health',
    endpoints: {
      movie: 'GET /movies/:id'
    },
    timestamp: res.locals.requestTimestamp
  });
});

// Get movie details with recommendations
app.get('/movies/:id', async (req, res) => {
  const movieId = parseInt(req.params.id, 10);
  
  // Validate movie ID
  if (isNaN(movieId) || movieId < 1) {
    console.log(`[${res.locals.requestTimestamp}] Invalid movie ID: ${req.params.id}`);
    return res.status(400).json({
      status: 'error',
      error: 'Invalid movie ID',
      message: 'Movie ID must be a positive integer',
      timestamp: res.locals.requestTimestamp
    });
  }
  
  // Check if movie exists
  if (!moviesData.hasOwnProperty(movieId)) {
    console.log(`[${res.locals.requestTimestamp}] Movie ID not found: ${movieId}`);
    return res.status(404).json({
      status: 'not_found',
      error: 'Movie not found',
      message: `Movie ID ${movieId} not found in dataset`,
      timestamp: res.locals.requestTimestamp
    });
  }
  
  try {
    // Get movie details
    const movieDetails = moviesData[movieId];
    
    console.log(`[${res.locals.requestTimestamp}] Fetching movie ${movieId}: ${movieDetails.title}`);
    
    // Call Recommendation Service through Circuit Breaker
    console.log(`[${res.locals.requestTimestamp}] Calling Recommendation Service for movie ${movieId} (Circuit Breaker: ${breaker.opened ? 'OPEN' : breaker.halfOpen ? 'HALF_OPEN' : 'CLOSED'})`);
    
    let recommendations = [];
    let recommendationsFromFallback = false;
    let circuitBreakerState = breaker.opened ? 'OPEN' : breaker.halfOpen ? 'HALF_OPEN' : 'CLOSED';
    
    try {
      recommendations = await breaker.fire(movieId);
      
      // Check if fallback was used by opossum
      if (Array.isArray(recommendations) && 
          recommendations.length === FALLBACK_RECOMMENDATIONS.length &&
          recommendations.every((val, idx) => val === FALLBACK_RECOMMENDATIONS[idx])) {
        recommendationsFromFallback = true;
        console.warn(`[${res.locals.requestTimestamp}] Circuit Breaker returned fallback recommendations (state: ${circuitBreakerState})`);
      } else {
        console.log(`[${res.locals.requestTimestamp}] Received ${recommendations.length} recommendations from Recommendation Service`);
      }
    } catch (error) {
      console.error(`[${res.locals.requestTimestamp}] Circuit Breaker error: ${error.message}`);
      recommendations = FALLBACK_RECOMMENDATIONS;
      recommendationsFromFallback = true;
    }
    
    // Aggregate response
    res.status(200).json({
      status: 'success',
      id: movieId,
      title: movieDetails.title,
      description: movieDetails.description,
      recommendations: recommendations,
      recommendationsFromFallback: recommendationsFromFallback,
      timestamp: res.locals.requestTimestamp
    });
    
  } catch (error) {
    console.error(`[${res.locals.requestTimestamp}] Error processing request: ${error.message}`);
    res.status(500).json({
      status: 'error',
      error: 'Internal Server Error',
      message: error.message,
      timestamp: res.locals.requestTimestamp
    });
  }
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
  console.log(`Movies: http://localhost:${PORT}/movies/:id`);
  console.log(`Communicating with Recommendation Service at: ${RECOMMENDATION_SERVICE_URL}`);
  console.log(`\nTimeout Protection:`);
  console.log(`- Recommendation Service timeout: ${RECOMMENDATION_TIMEOUT}ms`);
  console.log(`\n Circuit Breaker Configuration:`);
  console.log(`- Error threshold: ${CIRCUIT_BREAKER_OPTIONS.errorThresholdPercentage}%`);
  console.log(`- Reset timeout: ${CIRCUIT_BREAKER_OPTIONS.resetTimeout}ms`);
  console.log(`- Rolling count timeout: ${CIRCUIT_BREAKER_OPTIONS.rollingCountTimeout}ms`);
  console.log(`\n Fallback recommendations: ${FALLBACK_RECOMMENDATIONS.join(', ')}`);
  console.log(`==============================================\n`);
});
