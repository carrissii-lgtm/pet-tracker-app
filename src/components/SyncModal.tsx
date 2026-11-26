import React, { useState } from 'react';
import { Bluetooth, Wifi, Download, Upload, X, CheckCircle2, AlertCircle } from 'lucide-react';
import { PetProfile, SyncPayload } from '../types/pet';
import { downloadSyncBundle, syncViaBluetooth, syncWithWifiPeer } from '../utils/syncEngine';

interface SyncModalProps {
  pets: PetProfile[];
  onMergeIncoming: (incoming: PetProfile[]) => Promise<void>;
  onClose: () => void;
}

export const SyncModal: React.FC<SyncModalProps> = ({ pets, onMergeIncoming, onClose }) => {
  const [peerUrl, setPeerUrl] = useState('http://192.168.1.50:5173');
  const [status, setStatus] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const handleBluetoothSync = async () => {
    setBusy(true);
    setStatus(null);
    try {
      const peerName = await syncViaBluetooth(pets);
      setStatus({ type: 'ok', text: `Synced all 8 profiles via Bluetooth to ${peerName}.` });
    } catch (err) {
      setStatus({ type: 'err', text: err instanceof Error ? err.message : 'Bluetooth sync failed.' });
    } finally {
      setBusy(false);
    }
  };

  const handleWifiSync = async () => {
    setBusy(true);
    setStatus(null);
    try {
      const remotePets = await syncWithWifiPeer(peerUrl, pets);
      await onMergeIncoming(remotePets);
      setStatus({ type: 'ok', text: `Merged ${remotePets.length} profiles over Wi-Fi peer.` });
    } catch (err) {
      setStatus({ type: 'err', text: err instanceof Error ? err.message : 'Wi-Fi peer sync failed.' });
    } finally {
      setBusy(false);
    }
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as SyncPayload;
      if (!Array.isArray(parsed.pets)) throw new Error('Invalid PawVault sync file.');
      await onMergeIncoming(parsed.pets);
      setStatus({ type: 'ok', text: `Imported and merged ${parsed.pets.length} pet profiles.` });
    } catch (err) {
      setStatus({ type: 'err', text: err instanceof Error ? err.message : 'Failed to read sync file.' });
    }
  };

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Device Sync">
      <div className="modal-card">
        <div className="modal-header">
          <h2>Bluetooth & Wi-Fi Sync</h2>
          <button className="icon-btn" onClick={onClose} aria-label="Close sync modal">
            <X size={18} />
          </button>
        </div>
        <p className="muted">
          Same-browser tabs sync automatically over <code>BroadcastChannel</code>. Use Bluetooth, a local Wi-Fi peer, or a portable sync bundle to sync across phones and computers.
        </p>

        <div className="sync-grid">
          <div className="sync-box">
            <div className="sync-title">
              <Bluetooth size={18} /> <strong>Bluetooth Sync (Web BLE)</strong>
            </div>
            <p className="muted small">
              Pair with a nearby GATT-enabled device to push encrypted-at-rest local records.
            </p>
            <button className="btn btn-primary" onClick={handleBluetoothSync} disabled={busy}>
              <Bluetooth size={15} /> Connect & Push via Bluetooth
            </button>
          </div>

          <div className="sync-box">
            <div className="sync-title">
              <Wifi size={18} /> <strong>Wi-Fi LAN Peer Sync</strong>
            </div>
            <input
              type="url"
              value={peerUrl}
              onChange={(e) => setPeerUrl(e.target.value)}
              placeholder="http://192.168.1.50:5173"
              aria-label="Wi-Fi peer URL"
            />
            <button className="btn btn-primary" onClick={handleWifiSync} disabled={busy}>
              <Wifi size={15} /> Sync with Wi-Fi Peer
            </button>
          </div>
        </div>

        <div className="sync-file-row">
          <button className="btn btn-secondary" onClick={() => downloadSyncBundle(pets)}>
            <Download size={15} /> Export Sync Bundle (.json)
          </button>
          <label className="btn btn-secondary file-label">
            <Upload size={15} /> Import Sync Bundle
            <input type="file" accept=".json,application/json" onChange={handleImportFile} hidden />
          </label>
        </div>

        {status && (
          <div className={`status-banner ${status.type === 'ok' ? 'ok' : 'err'}`}>
            {status.type === 'ok' ? <CheckCircle2 size={16} /> : <AlertCircle size={16} />}
            <span>{status.text}</span>
          </div>
        )}
      </div>
    </div>
  );
};
