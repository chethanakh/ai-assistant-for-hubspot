const express = require('express');
const session = require('express-session');
const bodyParser = require('body-parser');
const path = require('path');
const http = require('http');
require('dotenv').config();

// Import WebSocket server
const ChatWebSocketServer = require('./websocket-server');

const app = express();
const PORT = process.env.PORT || 3000;

// Create HTTP server
const server = http.createServer(app);

// Middleware
app.use(bodyParser.json());
app.use(bodyParser.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, 'public')));

// Session configuration
app.use(session({
  secret: process.env.SESSION_SECRET || 'your-secret-key',
  resave: false,
  saveUninitialized: true,
  cookie: { secure: false } // Set to true in production with HTTPS
}));

// Set view engine
app.set('view engine', 'pug');
app.set('views', path.join(__dirname, 'views'));

// Routes
const oauthRoutes = require('./routes/oauth');
const chatRoutes = require('./routes/chat');

app.use('/oauth', oauthRoutes);
app.use('/chat', chatRoutes);

// Home route
app.get('/', (req, res) => {
  res.render('index', { 
    title: 'HubSpot AI Assistant',
    isAuthenticated: !!req.session.accessToken
  });
});

// Health check
app.get('/health', (req, res) => {
  res.json({ status: 'OK', timestamp: new Date().toISOString() });
});

// Error handling middleware
app.use((err, req, res, next) => {
  console.error('Error:', err);
  res.status(500).render('error', { 
    title: 'Error',
    message: 'Something went wrong!',
    error: process.env.NODE_ENV === 'development' ? err : {}
  });
});

// 404 handler
app.use((req, res) => {
  res.status(404).render('error', { 
    title: 'Page Not Found',
    message: 'The page you are looking for does not exist.',
    error: {}
  });
});

// Initialize WebSocket server
const chatWS = new ChatWebSocketServer(server);

// Add WebSocket info endpoint
app.get('/ws/info', (req, res) => {
  res.json({
    connectedClients: chatWS.getClientCount(),
    clients: chatWS.getClientInfo(),
    wsUrl: `ws://localhost:${PORT}`
  });
});

// Start server
server.listen(PORT, () => {
  console.log(`🚀 Server running on http://localhost:${PORT}`);
  console.log(`📊 Health check: http://localhost:${PORT}/health`);
  console.log(`🔌 WebSocket server running on ws://localhost:${PORT}`);
  console.log(`📈 WebSocket info: http://localhost:${PORT}/ws/info`);
});

module.exports = { app, server, chatWS };
