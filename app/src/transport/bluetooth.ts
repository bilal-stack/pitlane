// Web build: browsers cannot open a Bluetooth Classic socket, so only the demo car works.
import type { AdapterDevice, Transport } from './types';

export const bluetoothSupported = false;
const unsupported = () => Promise.reject(new Error('Bluetooth needs the Android app.'));

export const ensurePermissions = async () => false;
export const ensureBluetoothOn = async () => false;
export const pairedDevices = async (): Promise<AdapterDevice[]> => [];
export const discoverClassic = async (): Promise<AdapterDevice[]> => [];
export const scanBle = async (_seconds?: number): Promise<AdapterDevice[]> => [];
export const connectClassic = (_a: string, _n: string): Promise<Transport> => unsupported();
export const connectBle = (_a: string, _n: string): Promise<Transport> => unsupported();
