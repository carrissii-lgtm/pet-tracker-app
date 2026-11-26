import { PetProfile, SyncPayload } from '../types/pet';

const SYNC_CHANNEL = 'pawvault_wifi_sync_v1';
const BLE_SERVICE_UUID = '0000ffe0-0000-1000-8000-00805f9b34fb';
const BLE_CHAR_UUID = '0000ffe1-0000-1000-8000-00805f9b34fb';

export function buildSyncPayload(pets: PetProfile[]): SyncPayload {
  return {
    schemaVersion: 1,
    exportedAt: new Date().toISOString(),
    sourceDevice: navigator.userAgent.includes('Mobile') ? 'Mobile Device' : 'Desktop Web',
    pets,
  };
}

/** Broadcasts updates to other open tabs/windows on the same device/browser. */
export function broadcastLocalWifiSync(pets: PetProfile[]): void {
  if (typeof BroadcastChannel === 'undefined') return;
  const ch = new BroadcastChannel(SYNC_CHANNEL);
  ch.postMessage(buildSyncPayload(pets));
  ch.close();
}

export function subscribeLocalWifiSync(onReceive: (pets: unknown[]) => void): () => void {
  if (typeof BroadcastChannel === 'undefined') return () => {};
  const ch = new BroadcastChannel(SYNC_CHANNEL);
  ch.onmessage = (ev) => {
    const payload = ev.data as SyncPayload | undefined;
    if (payload?.schemaVersion === 1 && Array.isArray(payload.pets)) {
      onReceive(payload.pets);
    }
  };
  return () => ch.close();
}

/** Sends sync payload to a local Wi-Fi peer endpoint (e.g., companion device on LAN). */
export async function syncWithWifiPeer(peerUrl: string, pets: PetProfile[]): Promise<PetProfile[]> {
  const cleanUrl = peerUrl.trim().replace(/\/+$/, '');
  if (!/^https?:\/\//i.test(cleanUrl)) {
    throw new Error('Enter the peer address starting with http:// or https://.');
  }
  if (window.location.protocol === 'https:' && cleanUrl.toLowerCase().startsWith('http://')) {
    throw new Error(
      'Browsers block http:// peers from a secure (https) page. Use an https:// peer address, or use Export / Import Sync Bundle instead.'
    );
  }
  const payload = buildSyncPayload(pets);
  const res = await fetch(`${cleanUrl}/api/pawvault/sync`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    throw new Error(`Wi-Fi peer responded with HTTP ${res.status}`);
  }
  const remote = (await res.json()) as Partial<SyncPayload>;
  if (remote?.schemaVersion !== 1 || !Array.isArray(remote.pets)) {
    throw new Error('Invalid sync payload returned by Wi-Fi peer.');
  }
  return remote.pets;
}

/** Exports a portable JSON sync bundle for AirDrop / Nearby Share / Wi-Fi transfer. */
export function downloadSyncBundle(pets: PetProfile[]): void {
  const payload = buildSyncPayload(pets);
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `pawvault-sync-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(url);
}

/** Connects via Web Bluetooth GATT to push pet sync chunks to a nearby BLE device. */
export async function syncViaBluetooth(pets: PetProfile[]): Promise<string> {
  const nav = navigator as Navigator & {
    bluetooth?: {
      requestDevice: (opts: { acceptAllDevices?: boolean; optionalServices?: string[] }) => Promise<{
        name?: string;
        gatt?: {
          connect: () => Promise<{
            getPrimaryService: (uuid: string) => Promise<{
              getCharacteristic: (uuid: string) => Promise<{
                writeValue: (data: BufferSource) => Promise<void>;
              }>;
            }>;
            disconnect: () => void;
          }>;
        };
      }>;
    };
  };

  if (!nav.bluetooth) {
    throw new Error(
      'Web Bluetooth is not supported in this browser. Use Chrome/Edge over HTTPS or localhost, or use Wi-Fi / Sync File.'
    );
  }

  const device = await nav.bluetooth.requestDevice({
    acceptAllDevices: true,
    optionalServices: [BLE_SERVICE_UUID],
  });

  if (!device.gatt) {
    throw new Error('Selected Bluetooth device does not expose GATT.');
  }

  const server = await device.gatt.connect();
  try {
    const service = await server.getPrimaryService(BLE_SERVICE_UUID);
    const char = await service.getCharacteristic(BLE_CHAR_UUID);
    const encoded = new TextEncoder().encode(JSON.stringify(buildSyncPayload(pets)));
    const chunkSize = 180;
    for (let i = 0; i < encoded.length; i += chunkSize) {
      await char.writeValue(encoded.slice(i, i + chunkSize));
    }
    return device.name || 'Bluetooth Peer';
  } finally {
    server.disconnect();
  }
}
