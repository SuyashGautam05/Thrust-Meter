// This file can be used for page-specific functionality
document.addEventListener('pageLoaded', (e) => {
    const pageName = e.detail.pageName;
    console.log(`Page loaded: ${pageName}`);

    // Add page-specific event listeners or functionality here
    switch (pageName) {
        case 'home':
            initHomePage();
            break;
        case 'dashboard':
            initDashboardPage();
            break;
        case 'reports':
            initReportsPage();
            break;
        case 'settings':
            initSettingsPage();
            break;
        case 'graph':
            initGraphPage();
            break;
    }
});

function initHomePage() {
    console.log('Home page initialized');
    // Add home page specific functionality
}

function initDashboardPage() {
    console.log('Dashboard page initialized');
    // Add dashboard page specific functionality
}

function initReportsPage() {
    console.log('Reports page initialized');
    // Add reports page specific functionality
}

function initSettingsPage() {
    console.log('Settings page initialized');
    // Add settings page specific functionality
}


function initGraphPage() {
  console.log('Graph page initialized');
  // Graph page specific functionality is handled in graph.js
}