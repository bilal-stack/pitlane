import { PermissionsAndroid, Platform } from 'react-native';
import RNBluetoothClassic, { type BluetoothDevice } from 'react-native-bluetooth-classic';
import { BleManager, type Characteristic, type Device } from 'react-native-ble-plx';
import { looksLikeObd, type AdapterDevice, type Transport } from './types';

export const bluetoothSupported = true;

/**
 * Android 12+ asks for "Nearby devices", with no location. Android 11 and older only let
 * an app find Bluetooth devices if it holds location, so it is asked for there; the
 * manifest declares it for those versions only (maxSdkVersion 30). Paired adapters
 * still connect without it, so a refusal only stops scanning.
 */
export async function ensurePermissions(): Promise<boolean> {
  if (Platform.OS !== 'android') return true;
  if (Number(Platform.Version) < 31) {
    const r = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION);
    return r === PermissionsAndroid.RESULTS.GRANTED;
  }
  const res = await PermissionsAndroid.requestMultiple([
    PermissionsAndroid.PERMISSIONS.BLUETOOTH_CONNECT,
    PermissionsAndroid.PERMISSIONS.BLUETOOTH_SCAN,
  ]);
  return Object.values(res).every((r) => r === PermissionsAndroid.RESULTS.GRANTED);
}

export async function ensureBluetoothOn(): Promise<boolean> {
  if (await RNBluetoothClassic.isBluetoothEnabled()) return true;
  return RNBluetoothClassic.requestBluetoothEnabled().catch(() => false);
}

// ---------- Bluetooth Classic (SPP): most cheap ELM327 dongles ----------

const toAdapter = (d: BluetoothDevice): AdapterDevice => ({
  id: d.address, name: d.name || d.address, kind: 'classic', likelyObd: looksLikeObd(d.name),
});

/** Paired devices first: most people pair the adapter in Android settings. */
export async function pairedDevices(): Promise<AdapterDevice[]> {
  return (await RNBluetoothClassic.getBondedDevices()).map(toAdapter);
}

export async function discoverClassic(): Promise<AdapterDevice[]> {
  try {
    return (await RNBluetoothClassic.startDiscovery()).map(toAdapter);
  } finally {
    RNBluetoothClassic.cancelDiscovery().catch(() => undefined);
  }
}

export async function connectClassic(address: string, name: string): Promise<Transport> {
  // The ELM327 ends every answer with '>' and no newline, so that is our delimiter.
  const device = await RNBluetoothClassic.connectToDevice(address, {
    delimiter: '>', charset: 'ascii', secureSocket: false,
  } as never);
  const closers = new Set<() => void>();
  const sub = RNBluetoothClassic.onDeviceDisconnected((e) => {
    if (e.device?.address === address) closers.forEach((c) => c());
  });
  return {
    label: name,
    send: async (text) => { await device.write(text, 'ascii'); },
    onData: (listener) => {
      const s = device.onDataReceived((e) => listener(e.data + '>'));
      return () => s.remove();
    },
    onClose: (listener) => { closers.add(listener); return () => { closers.delete(listener); }; },
    close: async () => { sub.remove(); await device.disconnect().catch(() => false); },
  };
}

// ---------- BLE: Vgate iCar Pro, OBDLink CX and similar ----------

let manager: BleManager | null = null;
const ble = () => (manager ??= new BleManager());

/** Scans for a few seconds and returns named devices. */
export function scanBle(seconds = 6): Promise<AdapterDevice[]> {
  return new Promise((resolve) => {
    const found = new Map<string, AdapterDevice>();
    ble().startDeviceScan(null, { allowDuplicates: false }, (err, d) => {
      if (err || !d) return;
      const name = d.name || d.localName;
      if (name) found.set(d.id, { id: d.id, name, kind: 'ble', likelyObd: looksLikeObd(name) });
    });
    setTimeout(() => { ble().stopDeviceScan(); resolve([...found.values()]); }, seconds * 1000);
  });
}

// Service / characteristic pairs used by common BLE OBD adapters.
const KNOWN = [
  { service: 'fff0', notify: 'fff1', write: 'fff2' },
  { service: 'ffe0', notify: 'ffe1', write: 'ffe1' },
  { service: '18f0', notify: '2af0', write: '2af1' },
];
const short = (uuid: string) => uuid.toLowerCase().slice(4, 8);

async function findChannel(d: Device): Promise<{ notify: Characteristic; write: Characteristic }> {
  const services = await d.services();
  for (const k of KNOWN) {
    const svc = services.find((s) => short(s.uuid) === k.service);
    if (!svc) continue;
    const chars = await svc.characteristics();
    const notify = chars.find((c) => short(c.uuid) === k.notify && (c.isNotifiable || c.isIndicatable));
    const write = chars.find((c) => short(c.uuid) === k.write && (c.isWritableWithResponse || c.isWritableWithoutResponse));
    if (notify && write) return { notify, write };
  }
  // Fall back to the first service offering both a notify and a write characteristic.
  for (const svc of services) {
    const chars = await svc.characteristics();
    const notify = chars.find((c) => c.isNotifiable);
    const write = chars.find((c) => c.isWritableWithoutResponse || c.isWritableWithResponse);
    if (notify && write) return { notify, write };
  }
  throw new Error('This device does not look like an OBD adapter.');
}

export async function connectBle(id: string, name: string): Promise<Transport> {
  const d = await (await ble().connectToDevice(id, { timeout: 10000 })).discoverAllServicesAndCharacteristics();
  const { notify, write } = await findChannel(d);
  const listeners = new Set<(chunk: string) => void>();
  const closers = new Set<() => void>();
  const monitor = notify.monitor((err, c) => {
    if (!err && c?.value) { const text = atob(c.value); listeners.forEach((l) => l(text)); }
  });
  const dis = d.onDisconnected(() => closers.forEach((c) => c()));
  return {
    label: name,
    send: async (text) => {
      const value = btoa(text);
      if (write.isWritableWithoutResponse) await write.writeWithoutResponse(value);
      else await write.writeWithResponse(value);
    },
    onData: (l) => { listeners.add(l); return () => { listeners.delete(l); }; },
    onClose: (l) => { closers.add(l); return () => { closers.delete(l); }; },
    close: async () => { monitor.remove(); dis.remove(); await d.cancelConnection().catch(() => undefined); },
  };
}
