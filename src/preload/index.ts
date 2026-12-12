import { contextBridge, ipcRenderer, webUtils, type IpcRendererEvent } from 'electron';
import type { OPiApi } from '../shared/app';

const call =
  (name: string) =>
  (...args: unknown[]) =>
    ipcRenderer.invoke(name, ...args);

const listen =
  (channel: string) =>
  <T>(listener: (value: T) => void) => {
    const handler = (_event: IpcRendererEvent, value: T) => listener(value);
    ipcRenderer.on(channel, handler);
    return () => {
      ipcRenderer.off(channel, handler);
    };
  };

const api: OPiApi = {
  getState: call('getState'),
  onState: listen('state'),
  onAudio: listen('audio'),
  onKey: listen('key'),
  send: call('send'),
  retry: call('retry'),
  stop: call('stop'),
  newChat: call('newChat'),
  openChat: call('openChat'),
  deleteChat: call('deleteChat'),
  transcribe: call('transcribe'),
  readAloud: call('readAloud'),
  stopReading: call('stopReading'),
  chooseTable: call('chooseTable'),
  dropTable: (file) => ipcRenderer.invoke('openTablePath', webUtils.getPathForFile(file)),
  closeTable: call('closeTable'),
  showSheet: call('showSheet'),
  selectCells: call('selectCells'),
  typeCell: call('typeCell'),
  undoTable: call('undoTable'),
  openInExcel: call('openInExcel'),
  openLink: call('openLink'),
  saveSettings: call('saveSettings'),
  saveKey: call('saveKey'),
};

contextBridge.exposeInMainWorld('oPi', api);
