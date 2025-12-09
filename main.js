const { app, BrowserWindow, ipcMain } = require('electron');
const path = require('path');
const fs = require('fs-extra');
const { exec } = require('child_process');
const isDev = process.env.NODE_ENV === 'development';

let mainWindow;
let serialPort = null;
let parser = null;

// Load serialport with correct API
let SerialPort;
let ReadlineParser;
try {
  const { SerialPort: SP } = require('serialport');
  const { ReadlineParser: RP } = require('@serialport/parser-readline');
  SerialPort = SP;
  ReadlineParser = RP;
  console.log('SerialPort module loaded successfully');
} catch (error) {
  console.error('Failed to load SerialPort module:', error.message);
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1200,
    height: 800,
    minWidth: 800,
    minHeight: 600,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      nodeIntegration: false,
      contextIsolation: true,
      enableRemoteModule: false
    },
    backgroundColor: '#f5f5f5',
    show: false
  });

  mainWindow.loadFile('index.html');
  
  if (isDev) {
    mainWindow.webContents.openDevTools();
    require('electron-reload')(__dirname, {
      electron: path.join(__dirname, 'node_modules', '.bin', 'electron'),
      hardResetMethod: 'exit'
    });
  }

  mainWindow.once('ready-to-show', () => {
    mainWindow.show();
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
    if (serialPort && serialPort.isOpen) {
      serialPort.close();
    }
  });
}

app.whenReady().then(createWindow);

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) {
    createWindow();
  }
});

// IPC handler for page navigation
ipcMain.handle('load-page', async (event, pageName) => {
  try {
    const pagePath = path.join(__dirname, 'pages', `${pageName}.html`);
    const content = await fs.readFile(pagePath, 'utf8');
    return content;
  } catch (error) {
    console.error('Error loading page:', error);
    return `<div class="error-page">
              <h2>Page Not Found</h2>
              <p>The requested page could not be loaded.</p>
            </div>`;
  }
});

// IPC handler for listing serial ports
ipcMain.handle('list-serial-ports', async () => {
  try {
    console.log('Attempting to list serial ports...');
    
    // Try using serialport module if available
    if (SerialPort) {
      try {
        const ports = await SerialPort.list();
        console.log('Ports found via serialport module:', ports);
        
        // Filter out Bluetooth devices
        const validPorts = ports.filter(port => {
          // Exclude Bluetooth
          if (port.path.includes('RFCOMM') || 
              port.manufacturer?.includes('Bluetooth') ||
              port.path?.includes('Bluetooth')) {
            return false;
          }
          return true;
        });
        
        console.log('Valid ports after filtering:', validPorts);
        
        if (validPorts.length > 0) {
          return validPorts;
        }
      } catch (error) {
        console.error('Error with SerialPort.list():', error.message);
      }
    }
    
    // Fallback methods based on platform
    if (process.platform === 'win32') {
      console.log('Using Windows fallback method...');
      return await getWindowsPorts();
    } else if (process.platform === 'linux') {
      console.log('Using Linux fallback method...');
      return getLinuxPorts();
    } else if (process.platform === 'darwin') {
      console.log('Using macOS fallback method...');
      return getMacPorts();
    }
    
    return [];
  } catch (error) {
    console.error('Error listing serial ports:', error);
    return [];
  }
});

// Windows fallback method
function getWindowsPorts() {
  return new Promise((resolve) => {
    exec('powershell Get-WmiObject -Class Win32_SerialPort | Select-Object Name, Description, DeviceID', (error, stdout) => {
      if (error) {
        console.error('Error getting serial ports from PowerShell:', error);
        // Try alternative method
        exec('wmic path win32_serialport get name,description', (error2, stdout2) => {
          if (error2) {
            console.error('Both methods failed:', error2);
            resolve([]);
            return;
          }
          parseWmicOutput(stdout2, resolve);
        });
        return;
      }
      
      const lines = stdout.split('\n').filter(line => line.trim() !== '');
      const ports = [];
      
      lines.forEach(line => {
        const match = line.match(/COM\d+/);
        if (match) {
          ports.push({
            path: match[0],
            manufacturer: line.includes('USB') ? 'USB Serial' : 'Serial Device'
          });
        }
      });
      
      console.log('Windows PowerShell ports:', ports);
      resolve(ports);
    });
  });
}

function parseWmicOutput(stdout, resolve) {
  const lines = stdout.split('\n').filter(line => line.trim() !== '');
  const ports = [];
  
  // Skip the header line
  for (let i = 1; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line) continue;
    
    // Extract COM port
    const match = line.match(/COM\d+/);
    if (match) {
      ports.push({
        path: match[0],
        manufacturer: line.includes('USB') ? 'USB Serial' : 'Serial Device'
      });
    }
  }
  
  console.log('Windows WMIC ports:', ports);
  resolve(ports);
}

// Linux fallback method
function getLinuxPorts() {
  try {
    const fs = require('fs');
    const devDir = '/dev';
    const files = fs.readdirSync(devDir);
    const ports = [];
    
    // Look for tty devices
    const ttyPattern = /^tty(USB|ACM|S)/;
    
    files.forEach(file => {
      if (ttyPattern.test(file)) {
        ports.push({
          path: `${devDir}/${file}`,
          manufacturer: 'Unknown'
        });
      }
    });
    
    console.log('Linux fallback ports:', ports);
    return ports;
  } catch (error) {
    console.error('Error getting Linux ports:', error);
    return [];
  }
}

// macOS fallback method
function getMacPorts() {
  try {
    const fs = require('fs');
    const devDir = '/dev';
    const files = fs.readdirSync(devDir);
    const ports = [];
    
    // Look for tty devices
    const ttyPattern = /^tty\./;
    
    files.forEach(file => {
      if (ttyPattern.test(file)) {
        ports.push({
          path: `${devDir}/${file}`,
          manufacturer: 'Unknown'
        });
      }
    });
    
    console.log('macOS fallback ports:', ports);
    return ports;
  } catch (error) {
    console.error('Error getting macOS ports:', error);
    return [];
  }
}

// IPC handler for connecting to a serial port
ipcMain.handle('connect-serial-port', async (event, port, baudRate) => {
  try {
    console.log(`Connecting to ${port} at ${baudRate} baud...`);
    
    if (!SerialPort) {
      return { success: false, error: 'SerialPort module not available' };
    }
    
    if (serialPort && serialPort.isOpen) {
      await serialPort.close();
    }
    
    serialPort = new SerialPort({
      path: port,
      baudRate: parseInt(baudRate)
    });
    
    parser = serialPort.pipe(new ReadlineParser({ delimiter: '\n' }));
    
    console.log('Successfully connected to serial port');
    return { success: true };
  } catch (error) {
    console.error('Error connecting to serial port:', error.message);
    return { success: false, error: error.message };
  }
});

// IPC handler for disconnecting from a serial port
ipcMain.handle('disconnect-serial-port', async () => {
  try {
    if (serialPort && serialPort.isOpen) {
      await serialPort.close();
      serialPort = null;
      parser = null;
      console.log('Disconnected from serial port');
    }
    return { success: true };
  } catch (error) {
    console.error('Error disconnecting from serial port:', error);
    return { success: false, error: error.message };
  }
});

// IPC handler for sending a command to the serial port
ipcMain.handle('send-serial-command', async (event, command) => {
  try {
    if (!serialPort || !serialPort.isOpen) {
      return { success: false, error: 'Serial port not connected' };
    }
    
    console.log(`Sending command: ${command}`);
    serialPort.write(command + '\n');
    return { success: true };
  } catch (error) {
    console.error('Error sending command:', error);
    return { success: false, error: error.message };
  }
});

// Set up data listener
ipcMain.on('start-data-listener', (event) => {
  if (!parser) {
    event.reply('serial-data', { error: 'Serial port not connected' });
    return;
  }
  
  console.log('Starting data listener...');
  
  // Remove any existing listeners to prevent duplicates
  parser.removeAllListeners('data');
  
  parser.on('data', (data) => {
    const dataString = data.toString().trim();
    
    // Only process non-empty lines
    if (dataString) {
      console.log('Raw serial line received:', dataString);
      
      // Send every line to the frontend for filtering
      event.reply('serial-data', { data: dataString });
    }
  });
  
  console.log('Data listener ready and waiting for data...');
});

ipcMain.on('stop-data-listener', () => {
  if (parser) {
    parser.removeAllListeners('data');
    console.log('Stopped data listener');
  }
});