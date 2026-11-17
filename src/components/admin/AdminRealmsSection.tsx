import React, { useState } from 'react';
import { Pencil, Plus, Save, Server, Trash2, X } from 'lucide-react';
import { apiFetch } from '../../lib/apiBase';
import type { ServerProfile, ServerRealm, WebServerState } from '../../lib/types';

interface AdminRealmsSectionProps {
  srv: ServerProfile;
  onStateChange: (next: WebServerState) => void;
}

export const AdminRealmsSection: React.FC<AdminRealmsSectionProps> = ({
  srv,
  onStateChange,
}) => {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState<Partial<ServerRealm>>({});
  const [addingOpen, setAddingOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [newSubCode, setNewSubCode] = useState<number>(srv.realms.length);
  const [newType, setNewType] = useState<ServerRealm['type']>('PVP');
  const [newPlayersOnline, setNewPlayersOnline] = useState<number>(0);
  const [newMaxPlayers, setNewMaxPlayers] = useState<number>(400);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const handleToggleRealm = async (realm: ServerRealm) => {
    setFeedback(null);
    setBusyId(realm.id);
    try {
      const res = await apiFetch(`/api/admin/servers/${srv.id}/realms/${realm.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ online: !realm.online }),
      });
      if (res.ok) {
        onStateChange((await res.json()) as WebServerState);
      }
    } finally {
      setBusyId(null);
    }
  };

  const startEdit = (realm: ServerRealm) => {
    setFeedback(null);
    setEditingId(realm.id);
    setEditDraft({
      name: realm.name,
      subCode: realm.subCode,
      type: realm.type,
      playersOnline: realm.playersOnline,
      maxPlayers: realm.maxPlayers,
    });
  };

  const handleSaveEdit = async (realmId: string) => {
    setFeedback(null);
    if (!editDraft.name?.trim()) {
      setFeedback({ type: 'err', text: 'Realm name cannot be empty.' });
      return;
    }
    setBusyId(realmId);
    try {
      const res = await apiFetch(`/api/admin/servers/${srv.id}/realms/${realmId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(editDraft),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ type: 'err', text: data.error || 'Failed to update realm.' });
        return;
      }
      onStateChange(data as WebServerState);
      setEditingId(null);
      setFeedback({ type: 'ok', text: `Updated realm "${editDraft.name.trim()}".` });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Unable to save realm.',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleAddRealm = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    if (!newName.trim()) {
      setFeedback({ type: 'err', text: 'Enter a realm name.' });
      return;
    }
    setBusyId('new');
    try {
      const res = await apiFetch(`/api/admin/servers/${srv.id}/realms`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: newName.trim(),
          subCode: newSubCode,
          type: newType,
          playersOnline: newPlayersOnline,
          maxPlayers: newMaxPlayers,
          online: true,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ type: 'err', text: data.error || 'Failed to create realm.' });
        return;
      }
      onStateChange(data as WebServerState);
      setFeedback({ type: 'ok', text: `Added sub-server realm "${newName.trim()}".` });
      setNewName('');
      setNewSubCode((prev) => prev + 1);
      setNewPlayersOnline(0);
      setAddingOpen(false);
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Unable to add realm.',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteRealm = async (realm: ServerRealm) => {
    setFeedback(null);
    setBusyId(realm.id);
    try {
      const res = await apiFetch(`/api/admin/servers/${srv.id}/realms/${realm.id}`, {
        method: 'DELETE',
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ type: 'err', text: data.error || 'Cannot delete realm.' });
        return;
      }
      onStateChange(data as WebServerState);
      if (editingId === realm.id) setEditingId(null);
      setFeedback({ type: 'ok', text: `Removed realm "${realm.name}".` });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Unable to delete realm.',
      });
    } finally {
      setBusyId(null);
    }
  };

  return (
    <section
      data-testid="adm-realms-section"
      className="rounded-sm border border-[#1E2837] bg-[#091428] p-5 space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Server className="h-4 w-4 text-[#C8AA6E]" aria-hidden="true" />
          <h2 className="font-display text-base font-semibold text-[#F0E6D2]">
            Sub-Server Realms ({srv.shortCode})
          </h2>
        </div>

        <button
          type="button"
          data-testid="toggle-add-realm-btn"
          onClick={() => {
            setAddingOpen((o) => !o);
            setNewSubCode(srv.realms.length);
            setFeedback(null);
          }}
          className="gaming-btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#A8C7FA] whitespace-nowrap shrink-0"
        >
          {addingOpen ? <X className="h-3.5 w-3.5" aria-hidden="true" /> : <Plus className="h-3.5 w-3.5" aria-hidden="true" />}
          {addingOpen ? 'Cancel' : 'Add Realm'}
        </button>
      </div>

      {feedback && (
        <div
          role={feedback.type === 'err' ? 'alert' : 'status'}
          className={`rounded-sm border px-3 py-2 text-xs ${
            feedback.type === 'ok'
              ? 'border-[#0AC8B9]/45 bg-[#0AC8B9]/10 text-[#F0E6D2]'
              : 'border-red-900/60 bg-red-950/35 text-red-200'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {addingOpen && (
        <form
          onSubmit={handleAddRealm}
          data-testid="add-realm-form"
          className="grid grid-cols-2 gap-2.5 border-b border-[#1E2837] pb-4 sm:grid-cols-6"
        >
          <div className="col-span-2 sm:col-span-2">
            <label htmlFor="new-realm-name" className="mb-1 block text-[11px] font-medium text-[#C4C6D0]">
              Realm Name
            </label>
            <input
              id="new-realm-name"
              type="text"
              placeholder={`${srv.shortCode}-Sub2`}
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              className="w-full rounded-sm border border-[#1E2837] bg-[#010A13] px-2.5 py-1.5 text-xs text-[#F0E6D2]"
            />
          </div>
          <div>
            <label htmlFor="new-realm-subcode" className="mb-1 block text-[11px] font-medium text-[#C4C6D0]">
              SubCode
            </label>
            <input
              id="new-realm-subcode"
              type="number"
              min={0}
              max={999}
              value={newSubCode}
              onChange={(e) => setNewSubCode(Number(e.target.value) || 0)}
              className="w-full rounded-sm border border-[#1E2837] bg-[#010A13] px-2.5 py-1.5 font-mono text-xs tabular-nums text-[#F0E6D2]"
            />
          </div>
          <div>
            <label htmlFor="new-realm-type" className="mb-1 block text-[11px] font-medium text-[#C4C6D0]">
              Ruleset
            </label>
            <select
              id="new-realm-type"
              value={newType}
              onChange={(e) => setNewType(e.target.value as ServerRealm['type'])}
              className="w-full rounded-sm border border-[#1E2837] bg-[#010A13] px-2 py-1.5 text-xs text-[#F0E6D2]"
            >
              <option value="PVP">PVP</option>
              <option value="Non-PVP">Non-PVP</option>
              <option value="Castle Siege">Castle Siege</option>
            </select>
          </div>
          <div>
            <label htmlFor="new-realm-online" className="mb-1 block text-[11px] font-medium text-[#C4C6D0]">
              Players
            </label>
            <input
              id="new-realm-online"
              type="number"
              min={0}
              max={5000}
              value={newPlayersOnline}
              onChange={(e) => setNewPlayersOnline(Number(e.target.value) || 0)}
              className="w-full rounded-sm border border-[#1E2837] bg-[#010A13] px-2 py-1.5 font-mono text-xs tabular-nums text-[#F0E6D2]"
            />
          </div>
          <div>
            <label htmlFor="new-realm-max" className="mb-1 block text-[11px] font-medium text-[#C4C6D0]">
              Max Cap
            </label>
            <input
              id="new-realm-max"
              type="number"
              min={10}
              max={5000}
              value={newMaxPlayers}
              onChange={(e) => setNewMaxPlayers(Number(e.target.value) || 400)}
              className="w-full rounded-sm border border-[#1E2837] bg-[#010A13] px-2 py-1.5 font-mono text-xs tabular-nums text-[#F0E6D2]"
            />
          </div>
          <div className="col-span-2 flex justify-end sm:col-span-6">
            <button
              type="submit"
              disabled={busyId === 'new'}
              className="gaming-btn-gold inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-[#062E6F] whitespace-nowrap shrink-0"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              Create Sub-Server Realm
            </button>
          </div>
        </form>
      )}

      <div className="divide-y divide-[#1E2837]">
        {srv.realms.map((realm) => {
          const isEditing = editingId === realm.id;
          return (
            <div key={realm.id} className="py-3 first:pt-0 last:pb-0">
              {isEditing ? (
                <div className="space-y-2.5">
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-6">
                    <div className="col-span-2 sm:col-span-2">
                      <label htmlFor={`edit-r-name-${realm.id}`} className="mb-1 block text-[10px] text-[#A09B8C]">
                        Realm Name
                      </label>
                      <input
                        id={`edit-r-name-${realm.id}`}
                        type="text"
                        value={editDraft.name ?? ''}
                        onChange={(e) => setEditDraft((p) => ({ ...p, name: e.target.value }))}
                        className="w-full rounded-sm border border-[#1E2837] bg-[#010A13] px-2 py-1.5 text-xs text-[#F0E6D2]"
                      />
                    </div>
                    <div>
                      <label htmlFor={`edit-r-sub-${realm.id}`} className="mb-1 block text-[10px] text-[#A09B8C]">
                        SubCode
                      </label>
                      <input
                        id={`edit-r-sub-${realm.id}`}
                        type="number"
                        min={0}
                        max={999}
                        value={editDraft.subCode ?? 0}
                        onChange={(e) =>
                          setEditDraft((p) => ({ ...p, subCode: Number(e.target.value) || 0 }))
                        }
                        className="w-full rounded-sm border border-[#1E2837] bg-[#010A13] px-2 py-1.5 font-mono text-xs tabular-nums text-[#F0E6D2]"
                      />
                    </div>
                    <div>
                      <label htmlFor={`edit-r-type-${realm.id}`} className="mb-1 block text-[10px] text-[#A09B8C]">
                        Ruleset
                      </label>
                      <select
                        id={`edit-r-type-${realm.id}`}
                        value={editDraft.type ?? 'PVP'}
                        onChange={(e) =>
                          setEditDraft((p) => ({ ...p, type: e.target.value as ServerRealm['type'] }))
                        }
                        className="w-full rounded-sm border border-[#1E2837] bg-[#010A13] px-1.5 py-1.5 text-xs text-[#F0E6D2]"
                      >
                        <option value="PVP">PVP</option>
                        <option value="Non-PVP">Non-PVP</option>
                        <option value="Castle Siege">Castle Siege</option>
                      </select>
                    </div>
                    <div>
                      <label htmlFor={`edit-r-pop-${realm.id}`} className="mb-1 block text-[10px] text-[#A09B8C]">
                        Online
                      </label>
                      <input
                        id={`edit-r-pop-${realm.id}`}
                        type="number"
                        min={0}
                        max={5000}
                        value={editDraft.playersOnline ?? 0}
                        onChange={(e) =>
                          setEditDraft((p) => ({
                            ...p,
                            playersOnline: Number(e.target.value) || 0,
                          }))
                        }
                        className="w-full rounded-sm border border-[#1E2837] bg-[#010A13] px-2 py-1.5 font-mono text-xs tabular-nums text-[#F0E6D2]"
                      />
                    </div>
                    <div>
                      <label htmlFor={`edit-r-max-${realm.id}`} className="mb-1 block text-[10px] text-[#A09B8C]">
                        Max Cap
                      </label>
                      <input
                        id={`edit-r-max-${realm.id}`}
                        type="number"
                        min={10}
                        max={5000}
                        value={editDraft.maxPlayers ?? 400}
                        onChange={(e) =>
                          setEditDraft((p) => ({
                            ...p,
                            maxPlayers: Number(e.target.value) || 400,
                          }))
                        }
                        className="w-full rounded-sm border border-[#1E2837] bg-[#010A13] px-2 py-1.5 font-mono text-xs tabular-nums text-[#F0E6D2]"
                      />
                    </div>
                  </div>
                  <div className="flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setEditingId(null)}
                      className="rounded-sm border border-[#1E2837] px-2.5 py-1 text-xs text-[#A09B8C] hover:text-[#F0E6D2]"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      disabled={busyId === realm.id}
                      onClick={() => handleSaveEdit(realm.id)}
                      data-testid={`save-realm-${realm.id}`}
                      className="gaming-btn-gold inline-flex items-center gap-1 px-3 py-1 text-xs font-semibold text-[#062E6F]"
                    >
                      <Save className="h-3 w-3" aria-hidden="true" />
                      Save Realm
                    </button>
                  </div>
                </div>
              ) : (
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-[#F0E6D2]">
                      {realm.name}
                      <span className="ml-2 font-mono text-xs text-[#A09B8C]">
                        Sub-{realm.subCode} · {realm.type}
                      </span>
                    </div>
                    <div className="font-mono text-xs tabular-nums text-[#A09B8C]">
                      {realm.playersOnline} / {realm.maxPlayers} players
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleToggleRealm(realm)}
                      disabled={busyId === realm.id}
                      aria-label={`Toggle ${realm.name} status`}
                      className={`rounded-sm border px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                        realm.online
                          ? 'border-[#81C995]/55 bg-[#146C2E]/30 text-[#81C995] hover:bg-[#146C2E]/45'
                          : 'border-[#F28B82]/50 bg-[#601410]/40 text-[#F28B82] hover:bg-[#601410]/60'
                      }`}
                    >
                      {realm.online ? 'Online' : 'Offline'}
                    </button>
                    <button
                      type="button"
                      onClick={() => startEdit(realm)}
                      aria-label={`Edit realm ${realm.name}`}
                      className="rounded-sm p-1.5 text-[#A09B8C] hover:bg-[#1E2837] hover:text-[#F0E6D2]"
                    >
                      <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                    {srv.realms.length > 1 && (
                      <button
                        type="button"
                        onClick={() => handleDeleteRealm(realm)}
                        disabled={busyId === realm.id}
                        aria-label={`Delete realm ${realm.name}`}
                        className="rounded-sm p-1.5 text-[#A09B8C] hover:bg-red-950/50 hover:text-red-400"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
};
