const express = require('express');
const router = express.Router();
const { Client } = require('@hubspot/api-client');
const appConfig = require('../Hubspot Connector/src/app/app-hsmeta.json');

// HubSpot OAuth configuration
const CLIENT_ID = process.env.HUBSPOT_CLIENT_ID;
const CLIENT_SECRET = process.env.HUBSPOT_CLIENT_SECRET;
const REDIRECT_URI = process.env.HUBSPOT_REDIRECT_URI || 'http://localhost:3000/oauth/callback';
// Load scopes from HubSpot app configuration
const requiredScopes = appConfig.config.auth.requiredScopes || [];
const optionalScopes = appConfig.config.auth.optionalScopes || [];
const conditionalScopes = appConfig.config.auth.conditionalScopes || [];

// Separate scopes for OAuth request
const SCOPES = requiredScopes.join(' ');
const OPTIONAL_SCOPES = optionalScopes.join(' ');

// OAuth initiation
router.get('/connect', (req, res) => {
    const authUrl = `https://app.hubspot.com/oauth/authorize?client_id=${CLIENT_ID}&scope=${SCOPES}&optional_scope=${OPTIONAL_SCOPES}&redirect_uri=${encodeURIComponent(REDIRECT_URI)}`;
    res.redirect(authUrl);
});

// OAuth callback
router.get('/callback', async (req, res) => {
    const { code } = req.query;
    
    if (!code) {
        return res.render('error', { 
            title: 'OAuth Error',
            message: 'Authorization code not received',
            error: {}
        });
    }

    try {
        const hubspotClient = new Client();
        
        // Exchange code for tokens using the correct method signature
        const tokenResponse = await hubspotClient.oauth.tokensApi.create(
            'authorization_code',
            code,
            REDIRECT_URI,
            CLIENT_ID,
            CLIENT_SECRET
        );

        // Store tokens in session
        req.session.accessToken = tokenResponse.accessToken;
        req.session.refreshToken = tokenResponse.refreshToken;
        req.session.expiresAt = Date.now() + (tokenResponse.expiresIn * 1000);

        res.render('oauth-success', { 
            title: 'Connection Successful',
            message: 'Successfully connected to HubSpot!'
        });
    } catch (error) {
        console.error('OAuth callback error:', error);
        res.render('error', { 
            title: 'OAuth Error',
            message: 'Failed to connect to HubSpot',
            error: process.env.NODE_ENV === 'development' ? error : {}
        });
    }
});

// Check connection status
router.get('/status', (req, res) => {
    const isConnected = !!req.session.accessToken;
    const expiresAt = req.session.expiresAt;
    const isExpired = expiresAt && Date.now() > expiresAt;

    res.json({
        connected: isConnected && !isExpired,
        expiresAt: expiresAt ? new Date(expiresAt).toISOString() : null,
        expired: isExpired
    });
});

// Disconnect/logout
router.post('/disconnect', (req, res) => {
    req.session.destroy((err) => {
        if (err) {
            console.error('Session destruction error:', err);
            return res.status(500).json({ error: 'Failed to disconnect' });
        }
        res.json({ message: 'Disconnected successfully' });
    });
});

// Refresh access token
router.post('/refresh', async (req, res) => {
    const refreshToken = req.session.refreshToken;
    
    if (!refreshToken) {
        return res.status(401).json({ error: 'No refresh token available' });
    }
    
    try {
        const hubspotClient = new Client();
        
        // Refresh token using the correct method signature
        const tokenResponse = await hubspotClient.oauth.tokensApi.create(
            'refresh_token',
            refreshToken,
            REDIRECT_URI,
            CLIENT_ID,
            CLIENT_SECRET
        );
        
        // Update session with new tokens
        req.session.accessToken = tokenResponse.accessToken;
        req.session.refreshToken = tokenResponse.refreshToken || refreshToken; // Some implementations don't return new refresh token
        req.session.expiresAt = Date.now() + (tokenResponse.expiresIn * 1000);
        
        res.json({ 
            message: 'Token refreshed successfully',
            expiresAt: new Date(req.session.expiresAt).toISOString()
        });
    } catch (error) {
        console.error('Token refresh error:', error);
        req.session.destroy(); // Clear invalid session
        res.status(401).json({ error: 'Failed to refresh token. Please reconnect.' });
    }
});

module.exports = router;