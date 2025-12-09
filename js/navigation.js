// Navigation system for the app
document.addEventListener('DOMContentLoaded', () => {
  const navItems = document.querySelectorAll('.nav-item');
  const pageContent = document.getElementById('page-content');
  const pageTitle = document.getElementById('page-title');

  // Load home page by default
  loadPage('home');

  navItems.forEach(item => {
    item.addEventListener('click', (e) => {
      e.preventDefault();
      
      // Remove active class from all items
      navItems.forEach(nav => nav.classList.remove('active'));
      
      // Add active class to clicked item
      item.classList.add('active');
      
      // Get page name
      const pageName = item.dataset.page;
      
      // Load the page
      loadPage(pageName);
    });
  });

  async function loadPage(pageName) {
    try {
      console.log(`Loading page: ${pageName}`);
      
      // Update page title
      pageTitle.textContent = pageName.charAt(0).toUpperCase() + pageName.slice(1);
      
      // Load page content
      const content = await window.electronAPI.loadPage(pageName);
      pageContent.innerHTML = content;
      
      console.log(`Page content loaded for: ${pageName}`);
      
      // Load page-specific script if it exists
      loadPageScript(pageName);
      
      // Wait a moment for the DOM to settle
      await new Promise(resolve => setTimeout(resolve, 50));
      
      // Dispatch custom event for page load
      const event = new CustomEvent('pageLoaded', {
        detail: { pageName: pageName }
      });
      document.dispatchEvent(event);
      
      console.log(`Page ${pageName} loaded successfully and event dispatched`);
    } catch (error) {
      console.error('Error loading page:', error);
      pageContent.innerHTML = `
        <div class="error-page">
          <h2>Error Loading Page</h2>
          <p>Failed to load the requested page. Please try again.</p>
          <p style="color: #999; font-size: 12px;">${error.message}</p>
        </div>
      `;
    }
  }

  function loadPageScript(pageName) {
    // Remove any existing page-specific script
    const existingScript = document.getElementById('page-script');
    if (existingScript) {
      existingScript.remove();
      console.log('Removed existing page script');
    }

    // Only load scripts for pages that need them
    const scriptsToLoad = ['graph'];
    
    if (!scriptsToLoad.includes(pageName)) {
      console.log(`No script needed for ${pageName} page`);
      return;
    }

    // Load the page-specific script
    const scriptPath = `js/${pageName}.js`;
    const script = document.createElement('script');
    script.id = 'page-script';
    script.src = scriptPath;
    
    script.onerror = () => {
      console.warn(`Script not found: ${scriptPath} (this may be intentional)`);
    };
    
    script.onload = () => {
      console.log(`Script loaded successfully for ${pageName} page`);
    };
    
    document.body.appendChild(script);
    console.log(`Loading script: ${scriptPath}`);
  }
});