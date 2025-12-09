let graphInitialized = false;

document.addEventListener('pageLoaded', (e) => {
  if (e.detail.pageName === 'graph' && !graphInitialized) {
    console.log('Graph page loaded event received');
    setTimeout(initGraphPage, 100);
  }
});

function initGraphPage() {
  console.log('Initializing graph page...');
  
  // DOM Elements
  const comPortSelect = document.getElementById('com-port');
  const baudRateSelect = document.getElementById('baud-rate');
  const refreshBtn = document.getElementById('refresh-btn');
  const connectBtn = document.getElementById('connect-btn');
  const resetBtn = document.getElementById('reset-btn');
  const startBtn = document.getElementById('start-btn');
  const stopBtn = document.getElementById('stop-btn');
  const downloadBtn = document.getElementById('download-btn');
  const statusIndicator = document.getElementById('status-indicator');
  const statusText = document.getElementById('status-text');
  const graphsContainer = document.getElementById('graphs-container');
  const tareBtn = document.getElementById('tare-btn');
  const calibrateBtn = document.getElementById('calibrate-btn');
  
  // Check if elements exist
  if (!comPortSelect || !baudRateSelect || !refreshBtn) {
    console.error('Graph page elements not found');
    setTimeout(initGraphPage, 200);
    return;
  }
  
  console.log('All elements found, proceeding with initialization');
  graphInitialized = true;
  
  // Data storage
  let dataPoints = [];
  let isConnected = false;
  let isReceivingData = false;
  let charts = {};
  let visibleGraphs = {};
  
  // Graph configuration
  const graphConfigs = {
    v: { label: 'Vertical Load Cell (V)', color: 'rgba(75, 192, 192, 1)' },
    l: { label: 'Left Load Cell (L)', color: 'rgba(255, 99, 132, 1)' },
    r: { label: 'Right Load Cell (R)', color: 'rgba(54, 162, 235, 1)' },
    ti: { label: 'IC Temperature (TI)', color: 'rgba(255, 206, 86, 1)' },
    te: { label: 'ESC Temperature (TE)', color: 'rgba(75, 192, 192, 1)' },
    tm: { label: 'Motor Temperature (TM)', color: 'rgba(153, 102, 255, 1)' },
    rpm: { label: 'Rotor Speed (RPM)', color: 'rgba(255, 159, 64, 1)' }
  };
  
  // Value display elements
  const valueDisplays = {
    v: document.getElementById('val-v'),
    l: document.getElementById('val-l'),
    r: document.getElementById('val-r'),
    ti: document.getElementById('val-ti'),
    te: document.getElementById('val-te'),
    tm: document.getElementById('val-tm'),
    rpm: document.getElementById('val-rpm')
  };
  
  // Set up checkbox listeners
  Object.keys(graphConfigs).forEach(key => {
    const checkbox = document.getElementById(`check-${key}`);
    if (checkbox) {
      checkbox.addEventListener('change', (e) => {
        if (e.target.checked) {
          showGraph(key);
        } else {
          hideGraph(key);
        }
      });
    }
  });
  
  loadComPorts();
  
  refreshBtn.addEventListener('click', () => {
    console.log('Refresh button clicked');
    loadComPorts();
  });
  connectBtn.addEventListener('click', toggleConnection);
  resetBtn.addEventListener('click', resetConnection);
  startBtn.addEventListener('click', startDataReception);
  stopBtn.addEventListener('click', stopDataReception);
  tareBtn.addEventListener('click', sendTareCommand);
  calibrateBtn.addEventListener('click', sendCalibrateCommand);
  downloadBtn.addEventListener('click', downloadCSV);
  
  console.log('Event listeners attached');
  
  async function loadComPorts() {
    console.log('Loading COM ports...');
    try {
      comPortSelect.innerHTML = '<option value="">Loading...</option>';
      
      if (!window.electronAPI || !window.electronAPI.listSerialPorts) {
        throw new Error('electronAPI not available');
      }
      
      const ports = await window.electronAPI.listSerialPorts();
      console.log('Received ports:', ports);
      
      comPortSelect.innerHTML = '<option value="">Select Port</option>';
      
      if (!ports || ports.length === 0) {
        console.warn('No ports found');
        showNotification('No COM ports found. Make sure your device is connected.', 'warning');
        return;
      }
      
      ports.forEach((port) => {
        const option = document.createElement('option');
        option.value = port.path;
        option.textContent = `${port.path}${port.manufacturer ? ' - ' + port.manufacturer : ''}`;
        comPortSelect.appendChild(option);
      });
      
      showNotification(`Found ${ports.length} COM port(s)`, 'success');
    } catch (error) {
      console.error('Error loading COM ports:', error);
      comPortSelect.innerHTML = '<option value="">Error loading ports</option>';
      showNotification(`Failed to load COM ports: ${error.message}`, 'error');
    }
  }
  
  async function toggleConnection() {
    if (isConnected) {
      await disconnect();
    } else {
      await connect();
    }
  }
  
  async function connect() {
    const port = comPortSelect.value;
    const baudRate = baudRateSelect.value;
    
    if (!port) {
      showNotification('Please select a COM port', 'error');
      return;
    }
    
    try {
      console.log(`Connecting to ${port} at ${baudRate} baud...`);
      
      const result = await window.electronAPI.connectSerialPort(port, baudRate);
      
      if (result.success) {
        isConnected = true;
        updateConnectionStatus(true);
        connectBtn.textContent = 'Disconnect';
        startBtn.disabled = false;
        
        showNotification(`Connected to ${port} at ${baudRate} baud. Now click "Start Data".`, 'success');
        console.log('Connection successful');
      } else {
        showNotification(`Connection failed: ${result.error}`, 'error');
      }
    } catch (error) {
      console.error('Error connecting:', error);
      showNotification('Connection failed', 'error');
    }
  }
  
  async function disconnect() {
    try {
      console.log('Disconnecting...');
      
      if (isReceivingData) {
        stopDataReception();
      }
      
      const result = await window.electronAPI.disconnectSerialPort();
      
      if (result.success) {
        isConnected = false;
        updateConnectionStatus(false);
        connectBtn.textContent = 'Connect';
        startBtn.disabled = true;
        stopBtn.disabled = true;
        tareBtn.disabled = true;
        calibrateBtn.disabled = true;
        
        showNotification('Disconnected', 'info');
      } else {
        showNotification(`Disconnection failed: ${result.error}`, 'error');
      }
    } catch (error) {
      console.error('Error disconnecting:', error);
      showNotification('Disconnection failed', 'error');
    }
  }
  
  function resetConnection() {
    console.log('Resetting connection...');
    if (isConnected) {
      disconnect();
    }
    
    dataPoints = [];
    Object.values(charts).forEach(chart => {
      if (chart) {
        chart.data.labels = [];
        chart.data.datasets.forEach(dataset => {
          dataset.data = [];
        });
        chart.update();
      }
    });
    
    showNotification('Connection reset', 'info');
  }
  
  function updateConnectionStatus(connected) {
    if (connected) {
      statusIndicator.classList.remove('disconnected');
      statusIndicator.classList.add('connected');
      statusText.textContent = 'Connected';
    } else {
      statusIndicator.classList.remove('connected');
      statusIndicator.classList.add('disconnected');
      statusText.textContent = 'Disconnected';
    }
  }
  
  async function startDataReception() {
    if (!isConnected) {
      showNotification('Please connect first', 'error');
      return;
    }
    
    try {
      console.log('Starting data reception...');
      
      window.electronAPI.startDataListener(handleSerialData);
      
      await new Promise(resolve => setTimeout(resolve, 100));
      
      console.log('Sending S command to device...');
      const result = await window.electronAPI.sendSerialCommand('S');
      
      if (result.success) {
        isReceivingData = true;
        startBtn.disabled = true;
        stopBtn.disabled = false;
        tareBtn.disabled = true;
        calibrateBtn.disabled = true;
        
        showNotification('S command sent! Receiving data...', 'success');
      } else {
        showNotification(`Failed to send S command: ${result.error}`, 'error');
      }
    } catch (error) {
      console.error('Error starting data reception:', error);
      showNotification('Failed to start data reception', 'error');
    }
  }
  
  function stopDataReception() {
    console.log('Stopping data reception...');
    isReceivingData = false;
    startBtn.disabled = false;
    stopBtn.disabled = true;
    tareBtn.disabled = false;
    calibrateBtn.disabled = false;
    
    window.electronAPI.stopDataListener();
    
    if (isConnected) {
      window.electronAPI.sendSerialCommand('X');
    }
    
    showNotification('Data reception stopped', 'info');
  }
  
  async function sendTareCommand() {
    // Check if connected
    if (!isConnected) {
      showNotification('Please connect first', 'error');
      return;
    }
    
    // Check if data is NOT receiving (must be in stopped mode)
    if (isReceivingData) {
      showNotification('Stop data reception first before taring', 'warning');
      return;
    }
    
    try {
      console.log('Sending Tare command (T)...');
      tareBtn.disabled = true;
      
      const result = await window.electronAPI.sendSerialCommand('T');
      
      if (result.success) {
        showNotification('Tare command sent. Waiting for response...', 'info');
        console.log('Tare command sent successfully');
        
        // Wait a bit then re-enable button
        setTimeout(() => {
          tareBtn.disabled = false;
          showNotification('Tare command completed', 'success');
        }, 1000);
      } else {
        tareBtn.disabled = false;
        showNotification(`Failed to send Tare command: ${result.error}`, 'error');
        console.error('Failed to send Tare command:', result.error);
      }
    } catch (error) {
      console.error('Error sending Tare command:', error);
      tareBtn.disabled = false;
      showNotification('Failed to send Tare command', 'error');
    }
  }
  
  async function sendCalibrateCommand() {
    // Check if connected
    if (!isConnected) {
      showNotification('Please connect first', 'error');
      return;
    }
    
    // Check if data is NOT receiving (must be in stopped mode)
    if (isReceivingData) {
      showNotification('Stop data reception first before calibrating', 'warning');
      return;
    }
    
    try {
      console.log('Sending ESC Calibration command (C)...');
      calibrateBtn.disabled = true;
      tareBtn.disabled = true;
      startBtn.disabled = true;
      
      const result = await window.electronAPI.sendSerialCommand('C');
      
      if (result.success) {
        showNotification('ESC Calibration started... Motor will move to extremes. Please stand back!', 'warning');
        console.log('Calibration command sent successfully');
        
        // Wait 4 seconds for calibration to complete, then auto-start data
        console.log('Waiting 4 seconds for calibration to complete...');
        
        setTimeout(async () => {
          try {
            console.log('Auto-starting data reception after calibration...');
            
            // Set up listener first
            window.electronAPI.startDataListener(handleSerialData);
            
            // Wait a moment
            await new Promise(resolve => setTimeout(resolve, 100));
            
            // Send S command
            const startResult = await window.electronAPI.sendSerialCommand('S');
            
            if (startResult.success) {
              isReceivingData = true;
              startBtn.disabled = true;
              stopBtn.disabled = false;
              calibrateBtn.disabled = false;
              tareBtn.disabled = true;
              
              showNotification('ESC Calibration completed! Data receiving restarted.', 'success');
              console.log('Data reception auto-restarted after calibration');
            } else {
              calibrateBtn.disabled = false;
              tareBtn.disabled = false;
              startBtn.disabled = false;
              showNotification('Calibration completed but failed to restart data reception. Please click Start Data.', 'warning');
            }
          } catch (error) {
            console.error('Error auto-starting data after calibration:', error);
            calibrateBtn.disabled = false;
            tareBtn.disabled = false;
            startBtn.disabled = false;
            showNotification('Calibration completed. Please click Start Data manually.', 'info');
          }
        }, 4000);
        
      } else {
        calibrateBtn.disabled = false;
        tareBtn.disabled = false;
        startBtn.disabled = false;
        showNotification(`Failed to send Calibration command: ${result.error}`, 'error');
        console.error('Failed to send Calibration command:', result.error);
      }
    } catch (error) {
      console.error('Error sending Calibration command:', error);
      calibrateBtn.disabled = false;
      tareBtn.disabled = false;
      startBtn.disabled = false;
      showNotification('Failed to send Calibration command', 'error');
    }
  }
  
  function handleSerialData(data) {
    if (data.error) {
      console.error('Serial data error:', data.error);
      showNotification(`Serial error: ${data.error}`, 'error');
      return;
    }
    
    const dataString = data.data.trim();
    
    if (!dataString) {
      return;
    }
    
    const statusMessages = ['CONNECTED_OK', 'TARE_OK', 'CALIBRATION_START', 'CALIBRATE_OK', 'S', 'X'];
    
    if (statusMessages.includes(dataString)) {
      console.log('Status message:', dataString);
      return;
    }
    
    if (isNaN(dataString.charAt(0))) {
      console.log('Non-data message:', dataString);
      return;
    }
    
    processData(dataString);
  }
  
  function processData(dataString) {
    const values = dataString.split(',');
    
    if (values.length !== 7) {
      console.warn('Invalid data format:', dataString);
      return;
    }
    
    const numValues = values.map(v => {
      const num = parseFloat(v.trim());
      return isNaN(num) ? null : num;
    });
    
    if (numValues.some(v => v === null)) {
      console.warn('Invalid data (non-numeric):', dataString);
      return;
    }
    
    const dataPoint = {
      timestamp: new Date(),
      v: numValues[0],
      l: numValues[1],
      r: numValues[2],
      ti: numValues[3],
      te: numValues[4],
      tm: numValues[5],
      rpm: numValues[6]
    };
    
    console.log('Valid data point:', dataPoint);
    
    dataPoints.push(dataPoint);
    
    // Update live values
    updateLiveValues(dataPoint);
    
    // Update visible charts
    updateVisibleCharts(dataPoint);
  }
  
  function updateLiveValues(dataPoint) {
    valueDisplays.v.textContent = dataPoint.v.toFixed(2);
    valueDisplays.l.textContent = dataPoint.l.toFixed(2);
    valueDisplays.r.textContent = dataPoint.r.toFixed(2);
    valueDisplays.ti.textContent = dataPoint.ti.toFixed(1);
    valueDisplays.te.textContent = dataPoint.te.toFixed(1);
    valueDisplays.tm.textContent = dataPoint.tm.toFixed(1);
    valueDisplays.rpm.textContent = Math.round(dataPoint.rpm);
  }
  
  function updateVisibleCharts(dataPoint) {
    const timeLabel = dataPoint.timestamp.toLocaleTimeString();
    
    Object.keys(visibleGraphs).forEach(key => {
      if (visibleGraphs[key] && charts[key]) {
        const value = dataPoint[key];
        const chart = charts[key];
        
        chart.data.labels.push(timeLabel);
        chart.data.datasets[0].data.push(value);
        
        // Keep only last 50 points
        if (chart.data.labels.length > 50) {
          chart.data.labels.shift();
          chart.data.datasets[0].data.shift();
        }
        
        chart.update('none');
      }
    });
  }
  
  function createGraph(key) {
    console.log(`Creating graph for ${key}`);
    
    // Create card
    const card = document.createElement('div');
    card.className = 'graph-card';
    card.id = `graph-card-${key}`;
    
    const h3 = document.createElement('h3');
    h3.textContent = graphConfigs[key].label;
    
    const canvas = document.createElement('canvas');
    canvas.id = `canvas-${key}`;
    
    card.appendChild(h3);
    card.appendChild(canvas);
    graphsContainer.appendChild(card);
    
    // Create chart
    const ctx = canvas.getContext('2d');
    const config = graphConfigs[key];
    
    charts[key] = new Chart(ctx, {
      type: 'line',
      data: {
        labels: [],
        datasets: [{
          label: config.label,
          data: [],
          borderColor: config.color,
          backgroundColor: config.color.replace('1)', '0.1)'),
          borderWidth: 2,
          tension: 0.1,
          fill: true
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        scales: {
          x: {
            display: true
          },
          y: {
            beginAtZero: false
          }
        },
        plugins: {
          legend: {
            display: true
          }
        }
      }
    });
    
    // Populate with existing data
    dataPoints.forEach(point => {
      const timeLabel = point.timestamp.toLocaleTimeString();
      charts[key].data.labels.push(timeLabel);
      charts[key].data.datasets[0].data.push(point[key]);
    });
    
    if (charts[key].data.labels.length > 50) {
      const startIdx = charts[key].data.labels.length - 50;
      charts[key].data.labels = charts[key].data.labels.slice(startIdx);
      charts[key].data.datasets[0].data = charts[key].data.datasets[0].data.slice(startIdx);
    }
    
    charts[key].update();
  }
  
  function showGraph(key) {
    console.log(`Showing graph: ${key}`);
    visibleGraphs[key] = true;
    
    if (!charts[key]) {
      createGraph(key);
    } else {
      const card = document.getElementById(`graph-card-${key}`);
      if (card) {
        card.style.display = 'block';
      }
    }
  }
  
  function hideGraph(key) {
    console.log(`Hiding graph: ${key}`);
    visibleGraphs[key] = false;
    
    const card = document.getElementById(`graph-card-${key}`);
    if (card) {
      card.style.display = 'none';
    }
  }
  
  function downloadCSV() {
    if (dataPoints.length === 0) {
      showNotification('No data to download', 'error');
      return;
    }
    
    let csvContent = "Timestamp,V,L,R,TI,TE,TM,RPM\n";
    
    dataPoints.forEach(point => {
      const timestamp = point.timestamp.toLocaleString();
      csvContent += `${timestamp},${point.v},${point.l},${point.r},${point.ti},${point.te},${point.tm},${point.rpm}\n`;
    });
    
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', `thrustmeter_data_${new Date().toISOString().slice(0, 19).replace(/:/g, '-')}.csv`);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    
    showNotification(`CSV file downloaded with ${dataPoints.length} data points`, 'success');
  }
  
  function showNotification(message, type) {
    const notification = document.createElement('div');
    notification.className = `notification ${type}`;
    notification.textContent = message;
    notification.style.cssText = `
      position: fixed;
      top: 20px;
      right: 20px;
      padding: 15px 20px;
      border-radius: 4px;
      color: white;
      font-weight: 500;
      z-index: 10000;
      opacity: 0;
      transition: opacity 0.3s;
      height: 80px;
    `;
    
    const colors = {
      success: '#4CAF50',
      error: '#f44336',
      warning: '#ff9800',
      info: '#2196F3'
    };
    notification.style.backgroundColor = colors[type] || colors.info;
    
    document.body.appendChild(notification);
    
    setTimeout(() => {
      notification.style.opacity = '1';
    }, 10);
    
    setTimeout(() => {
      notification.style.opacity = '0';
      setTimeout(() => {
        if (notification.parentNode) {
          document.body.removeChild(notification);
        }
      }, 300);
    }, 3000);
  }
}