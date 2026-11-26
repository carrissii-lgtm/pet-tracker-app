import React, { useState } from 'react';
import { Bluetooth, Wifi, Download, Upload, X, CheckCircle2, AlertCircle } from 'lucide-react';
import { PetProfile, SyncPayload } from '../types/pet';
import { downloadSyncBundle, syncViaBluetooth, syncWithWifiPeer } from '../utils/syncEngine';
import { isValidPet } from '../db/petDatabase';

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
      setStatus({ type: 'ok', text: `Sent ${pets.length} profiles via Bluetooth to ${peerName}.` });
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
      let parsed: Partial<SyncPayload>;
      try {
        parsed = JSON.parse(text) as Partial<SyncPayload>;
      } catch {
        throw new Error('That file is not valid JSON. Nothing was changed.');
      }
      if (parsed?.schemaVersion !== 1 || !Array.isArray(parsed.pets)) {
        throw new Error('This is not a PawVault sync file. Nothing was changed.');
      }
      const valid = parsed.pets.filter(isValidPet);
      if (valid.length === 0) {
        throw new Error('No valid pet profiles in this file. Nothing was changed.');
      }
      await onMergeIncoming(valid);
      const skipped = parsed.pets.length - valid.length;
      setStatus({
        type: 'ok',
        text: `Imported ${valid.length} pet profiles (newer copies replace older ones)${skipped ? `; skipped ${skipped} damaged entries` : ''}.`,
      });
    } catch (err) {
      setStatus({ type: 'err', text: err instanceof Error ? err.message : 'Failed to read sync file.' });
    } finally {
      e.target.value = '';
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
          Open tabs in this browser stay in sync automatically. To move records to another phone or computer, use <strong>Export Sync Bundle</strong> and import the file on the other device.
        </p>
        <p className="muted small">
          Bluetooth and Wi-Fi peer sync are experimental: they only work with a receiving device or server that speaks the PawVault sync protocol, which is not included yet.
        </p>

        <div className="sync-grid">
          <div className="sync-box">
            <div className="sync-title">
              <Bluetooth size={18} /> <strong>Bluetooth Sync (Web BLE)</strong>
            </div>
            <p className="muted small">
              Sends your records, unencrypted, to a nearby Bluetooth LE device running a PawVault receiver.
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
