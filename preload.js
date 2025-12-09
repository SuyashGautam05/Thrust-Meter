const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  loadPage: (pageName) => ipcRenderer.invoke('load-page', pageName),
  listSerialPorts: () => ipcRenderer.invoke('list-serial-ports'),
  connectSerialPort: (port, baudRate) => ipcRenderer.invoke('connect-serial-port', port, baudRate),
  disconnectSerialPort: () => ipcRenderer.invoke('disconnect-serial-port'),
  sendSerialCommand: (command) => ipcRenderer.invoke('send-serial-command', command),
  startDataListener: (callback) => {
    ipcRenderer.on('serial-data', (_, data) => callback(data));
    ipcRenderer.send('start-data-listener');
  },
  stopDataListener: () => {
    ipcRenderer.removeAllListeners('serial-data');
    ipcRenderer.send('stop-data-listener');
  }
});