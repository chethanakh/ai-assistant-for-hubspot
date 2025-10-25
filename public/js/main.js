// Main JavaScript file for HubSpot AI Assistant

// Global utilities
window.HubSpotAI = {
  // Show loading state
  showLoading: function(element) {
    if (element) {
      element.classList.add('loading');
      element.disabled = true;
    }
  },
  
  // Hide loading state
  hideLoading: function(element) {
    if (element) {
      element.classList.remove('loading');
      element.disabled = false;
    }
  },
  
  // Show toast notification
  showToast: function(message, type = 'info') {
    // Create toast element
    const toast = document.createElement('div');
    toast.className = `alert alert-${type} alert-dismissible fade show position-fixed`;
    toast.style.cssText = 'top: 20px; right: 20px; z-index: 9999; min-width: 300px;';
    toast.innerHTML = `
      ${message}
      <button type="button" class="btn-close" data-bs-dismiss="alert"></button>
    `;
    
    document.body.appendChild(toast);
    
    // Auto remove after 5 seconds
    setTimeout(() => {
      if (toast.parentNode) {
        toast.remove();
      }
    }, 5000);
  },
  
  // Format timestamp
  formatTime: function(timestamp) {
    return new Date(timestamp).toLocaleTimeString();
  },
  
  // Check if user is authenticated
  checkAuth: async function() {
    try {
      const response = await fetch('/oauth/status');
      const status = await response.json();
      return status.connected;
    } catch (error) {
      console.error('Auth check failed:', error);
      return false;
    }
  }
};

// Initialize app when DOM is loaded
document.addEventListener('DOMContentLoaded', function() {
  console.log('HubSpot AI Assistant loaded');
  
  // Add Bootstrap icons if not already present
  if (!document.querySelector('link[href*="bootstrap-icons"]')) {
    const iconLink = document.createElement('link');
    iconLink.rel = 'stylesheet';
    iconLink.href = 'https://cdn.jsdelivr.net/npm/bootstrap-icons@1.7.2/font/bootstrap-icons.css';
    document.head.appendChild(iconLink);
  }
  
  // Check authentication status on page load
  HubSpotAI.checkAuth().then(isAuthenticated => {
    if (!isAuthenticated && window.location.pathname.startsWith('/chat')) {
      window.location.href = '/oauth/connect';
    }
  });
});

// Global error handler
window.addEventListener('error', function(e) {
  console.error('Global error:', e.error);
  HubSpotAI.showToast('An unexpected error occurred. Please try again.', 'danger');
});

// Handle fetch errors globally
const originalFetch = window.fetch;
window.fetch = function(...args) {
  return originalFetch.apply(this, args).catch(error => {
    console.error('Fetch error:', error);
    HubSpotAI.showToast('Network error. Please check your connection.', 'warning');
    throw error;
  });
};