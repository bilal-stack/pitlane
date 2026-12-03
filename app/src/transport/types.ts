/** A byte pipe to an ELM327: Bluetooth Classic, BLE, or the built-in simulator. */
export interface Transport {
  readonly label: string;
  send(text: string): Promise<void>;
  /** Subscribes to text from the adapter; returns an unsubscribe function. */
  onData(listener: (chunk: string) => void): () => void;
  /** Called once if the link drops on its own (adapter unplugged, out of range). */
  onClose(listener: () => void): () => void;
  close(): Promise<void>;
}

export interface AdapterDevice {
  id: string;
  name: string;
  kind: 'classic' | 'ble' | 'demo';
  /** Adapters usually advertise as OBDII, OBD2, V-LINK, VEEPEAK, VGATE, ELM327... */
  likelyObd: boolean;
}

const OBD_NAMES = /OBD|ELM|V-?LINK|VEEPEAK|VGATE|ICAR|KONNWEI|BAFX|OBDLINK|CARISTA|SCAN/i;
export const looksLikeObd = (name: string | null | undefined) => !!name && OBD_NAMES.test(name);
