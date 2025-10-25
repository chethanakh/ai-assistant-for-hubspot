const express = require('express');
const router = express.Router();
const { Client } = require('@hubspot/api-client');

// Middleware to check authentication
const requireAuth = (req, res, next) => {
  if (!req.session.accessToken) {
    return res.redirect('/oauth/connect');
  }
  
  // Check if token is expired
  if (req.session.expiresAt && Date.now() > req.session.expiresAt) {
    return res.redirect('/oauth/connect');
  }
  
  next();
};

// Chat interface
router.get('/', requireAuth, (req, res) => {
  res.render('chat', { 
    title: 'AI Chat Assistant',
    isAuthenticated: true
  });
});

// Send message endpoint
router.post('/message', requireAuth, async (req, res) => {
  const { message } = req.body;
  
  if (!message) {
    return res.status(400).json({ error: 'Message is required' });
  }

  try {
    // Initialize HubSpot client with access token
    const hubspotClient = new Client({ accessToken: req.session.accessToken });
    
    // Here you would implement your AI logic
    // For now, we'll return a simple response based on the message
    let response = await processMessage(message, hubspotClient);
    
    res.json({ 
      response: response,
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    console.error('Chat message error:', error);
    res.status(500).json({ 
      error: 'Failed to process message',
      details: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
});

// Process message function (placeholder for AI logic)
async function processMessage(message, hubspotClient) {
  const lowerMessage = message.toLowerCase();
  
  try {
    // Example: Get contacts if user asks about contacts
    if (lowerMessage.includes('contact') || lowerMessage.includes('lead')) {
      const contactsResponse = await hubspotClient.crm.contacts.basicApi.getPage(5);
      const contactCount = contactsResponse.total || 0;
      return `You have ${contactCount} contacts in your HubSpot account. Would you like me to show you more details about specific contacts?`;
    }
    
    // Example: Get companies
    if (lowerMessage.includes('company') || lowerMessage.includes('companies')) {
      try {
        const companiesResponse = await hubspotClient.crm.companies.basicApi.getPage(5);
        const companyCount = companiesResponse.total || 0;
        return `You have ${companyCount} companies in your HubSpot account. I can help you analyze or manage your company data.`;
      } catch (error) {
        return "I can help you with company information, but I need proper permissions to access your company data.";
      }
    }
    
    // Example: General help
    if (lowerMessage.includes('help') || lowerMessage.includes('what can you do')) {
      return `I'm your HubSpot AI assistant! I can help you with:
      
      • Viewing and analyzing your contacts
      • Managing company information
      • Providing insights about your CRM data
      • Answering questions about your HubSpot account
      
      Try asking me about your contacts or companies!`;
    }
    
    // Default response
    return `I understand you're asking about: "${message}". I'm still learning! Currently, I can help you with contacts, companies, and general HubSpot questions. What specific information would you like to know about your HubSpot account?`;
    
  } catch (error) {
    console.error('Error processing message:', error);
    return "I encountered an error while processing your request. Please make sure your HubSpot connection is active and try again.";
  }
}

// Get chat history (placeholder)
router.get('/history', requireAuth, (req, res) => {
  // In a real application, you'd store chat history in a database
  res.json({ 
    messages: req.session.chatHistory || [],
    message: 'Chat history feature coming soon!'
  });
});

module.exports = router;