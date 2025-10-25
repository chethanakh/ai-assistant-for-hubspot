const WebSocket = require('ws');
const { v4: uuidv4 } = require('uuid');
const { Client } = require('@hubspot/api-client');

class ChatWebSocketServer {
    constructor(server) {
        this.wss = new WebSocket.Server({ server });
        this.clients = new Map();
        this.setupWebSocketServer();
    }

    setupWebSocketServer() {
        this.wss.on('connection', (ws, req) => {
            const clientId = uuidv4();
            console.log(`🔌 New WebSocket connection: ${clientId}`);
            
            // Store client with metadata
            this.clients.set(clientId, {
                ws: ws,
                sessionId: req.headers['x-session-id'] || null,
                connectedAt: new Date(),
                lastActivity: new Date()
            });

            // Send welcome message
            this.sendMessage(ws, {
                type: 'connection',
                data: {
                    clientId: clientId,
                    message: 'Connected to HubSpot AI Assistant',
                    timestamp: new Date().toISOString()
                }
            });

            // Handle incoming messages
            ws.on('message', async (data) => {
                try {
                    const message = JSON.parse(data.toString());
                    await this.handleMessage(clientId, message);
                } catch (error) {
                    console.error('Error parsing WebSocket message:', error);
                    this.sendError(ws, 'Invalid message format');
                }
            });

            // Handle client disconnect
            ws.on('close', () => {
                console.log(`🔌 WebSocket disconnected: ${clientId}`);
                this.clients.delete(clientId);
            });

            // Handle WebSocket errors
            ws.on('error', (error) => {
                console.error(`WebSocket error for client ${clientId}:`, error);
                this.clients.delete(clientId);
            });

            // Update last activity
            ws.on('pong', () => {
                const client = this.clients.get(clientId);
                if (client) {
                    client.lastActivity = new Date();
                }
            });
        });

        // Ping clients every 30 seconds to keep connection alive
        setInterval(() => {
            this.pingClients();
        }, 30000);

        console.log('🚀 WebSocket server initialized');
    }

    async handleMessage(clientId, message) {
        const client = this.clients.get(clientId);
        if (!client) return;

        client.lastActivity = new Date();

        switch (message.type) {
            case 'chat_message':
                await this.handleChatMessage(clientId, message.data);
                break;
            case 'auth_token':
                await this.handleAuthToken(clientId, message.data);
                break;
            case 'ping':
                this.sendMessage(client.ws, { type: 'pong', timestamp: new Date().toISOString() });
                break;
            default:
                this.sendError(client.ws, `Unknown message type: ${message.type}`);
        }
    }

    async handleChatMessage(clientId, data) {
        const client = this.clients.get(clientId);
        if (!client) return;

        const { message, accessToken } = data;

        if (!message) {
            this.sendError(client.ws, 'Message is required');
            return;
        }

        try {
            // Send typing indicator
            this.sendMessage(client.ws, {
                type: 'typing',
                data: { typing: true }
            });

            // Process the message
            let response;
            if (accessToken) {
                response = await this.processMessageWithHubSpot(message, accessToken);
            } else {
                response = await this.processMessage(message);
            }

            // Send typing indicator stop
            this.sendMessage(client.ws, {
                type: 'typing',
                data: { typing: false }
            });

            // Send response
            this.sendMessage(client.ws, {
                type: 'chat_response',
                data: {
                    response: response,
                    timestamp: new Date().toISOString(),
                    messageId: uuidv4()
                }
            });

        } catch (error) {
            console.error('Error processing chat message:', error);
            
            // Send typing indicator stop
            this.sendMessage(client.ws, {
                type: 'typing',
                data: { typing: false }
            });

            this.sendError(client.ws, 'Failed to process message. Please try again.');
        }
    }

    async handleAuthToken(clientId, data) {
        const client = this.clients.get(clientId);
        if (!client) return;

        client.accessToken = data.accessToken;
        client.expiresAt = data.expiresAt;

        this.sendMessage(client.ws, {
            type: 'auth_confirmed',
            data: { message: 'Authentication token received' }
        });
    }

    async processMessageWithHubSpot(message, accessToken) {
        const hubspotClient = new Client({ accessToken });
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

            // Example: Get recent deals
            if (lowerMessage.includes('deal') || lowerMessage.includes('sales')) {
                try {
                    const dealsResponse = await hubspotClient.crm.deals.basicApi.getPage(5);
                    const dealCount = dealsResponse.total || 0;
                    return `You have ${dealCount} deals in your HubSpot account. I can help you analyze your sales pipeline and deal data.`;
                } catch (error) {
                    return "I can help you with deal information, but I need proper permissions to access your deals data.";
                }
            }
            
            // Example: General help
            if (lowerMessage.includes('help') || lowerMessage.includes('what can you do')) {
                return `I'm your HubSpot AI assistant! I can help you with:
                
• Viewing and analyzing your contacts
• Managing company information
• Analyzing your sales deals and pipeline
• Providing insights about your CRM data
• Answering questions about your HubSpot account

Try asking me about your contacts, companies, or deals!`;
            }
            
            // Default response
            return `I understand you're asking about: "${message}". I'm still learning! Currently, I can help you with contacts, companies, deals, and general HubSpot questions. What specific information would you like to know about your HubSpot account?`;
            
        } catch (error) {
            console.error('Error processing message with HubSpot:', error);
            return "I encountered an error while processing your request. Please make sure your HubSpot connection is active and try again.";
        }
    }

    async processMessage(message) {
        // Fallback processing without HubSpot access
        const lowerMessage = message.toLowerCase();
        
        if (lowerMessage.includes('help') || lowerMessage.includes('what can you do')) {
            return `I'm your HubSpot AI assistant! To get started, please connect your HubSpot account first. Once connected, I can help you with:
            
• Viewing and analyzing your contacts
• Managing company information
• Analyzing your sales deals and pipeline
• Providing insights about your CRM data

Please connect to HubSpot to unlock all features!`;
        }
        
        return `Hello! I'd love to help you with: "${message}". However, I need access to your HubSpot account first. Please connect your HubSpot account to get personalized assistance with your CRM data.`;
    }

    sendMessage(ws, message) {
        if (ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify(message));
        }
    }

    sendError(ws, error) {
        this.sendMessage(ws, {
            type: 'error',
            data: {
                error: error,
                timestamp: new Date().toISOString()
            }
        });
    }

    pingClients() {
        this.clients.forEach((client, clientId) => {
            if (client.ws.readyState === WebSocket.OPEN) {
                client.ws.ping();
            } else {
                this.clients.delete(clientId);
            }
        });
    }

    // Broadcast message to all connected clients
    broadcast(message) {
        this.clients.forEach((client) => {
            this.sendMessage(client.ws, message);
        });
    }

    // Get connected clients count
    getClientCount() {
        return this.clients.size;
    }

    // Get client info
    getClientInfo() {
        const clientInfo = [];
        this.clients.forEach((client, clientId) => {
            clientInfo.push({
                clientId,
                connectedAt: client.connectedAt,
                lastActivity: client.lastActivity,
                hasAccessToken: !!client.accessToken
            });
        });
        return clientInfo;
    }
}

module.exports = ChatWebSocketServer;