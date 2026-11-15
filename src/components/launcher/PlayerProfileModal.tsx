import React, { useEffect, useState } from 'react';
import { Check, Pencil, Shield, X } from 'lucide-react';
import { MU_CLASS_AVATARS } from '../../lib/muClassAvatars';
import {
  DEFAULT_MU_CLASS_ID,
  getMuClassById,
  MU_CHARACTER_CLASSES,
  type MuClassId,
} from '../../lib/muClasses';

interface PlayerProfileModalProps {
  open: boolean;
  playerName: string;
  characterClassId?: MuClassId;
  onClose: () => void;
  onSave: (nextName: string, nextClassId: MuClassId) => void;
}

export const PlayerProfileModal: React.FC<PlayerProfileModalProps> = ({
  open,
  playerName,
  characterClassId,
  onClose,
  onSave,
}) => {
  const [nameDraft, setNameDraft] = useState(playerName.trim() || 'DARK_KNIGHT_99');
  const [selectedClassId, setSelectedClassId] = useState<MuClassId>(
    characterClassId ?? DEFAULT_MU_CLASS_ID
  );
  const [error, setError] = useState('');

  useEffect(() => {
    if (open) {
      setNameDraft(playerName.trim() || 'DARK_KNIGHT_99');
      setSelectedClassId(characterClassId ?? DEFAULT_MU_CLASS_ID);
      setError('');
    }
  }, [open, playerName, characterClassId]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const selectedClass = getMuClassById(selectedClassId);
  const selectedAvatar = MU_CLASS_AVATARS[selectedClass.id];

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = nameDraft.trim();
    if (cleaned.length < 2) {
      setError('Player name must be at least 2 characters.');
      return;
    }
    if (cleaned.length > 24) {
      setError('Player name cannot exceed 24 characters.');
      return;
    }
    onSave(cleaned, selectedClassId);
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="player-profile-modal-title"
      data-testid="player-profile-modal"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
    >
      <form
        onSubmit={handleSubmit}
        className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-[#44474F] bg-[#181B20] shadow-[0_24px_64px_rgba(0,0,0,0.85)]"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#33363F] bg-[#1D2026] px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <Shield className="h-4 w-4 text-[#A8C7FA]" aria-hidden="true" />
            <div>
              <h2
                id="player-profile-modal-title"
                className="font-display text-sm font-bold tracking-wider uppercase text-[#E3E2E6]"
              >
                Player Profile &amp; Character Class Icon
              </h2>
              <p className="text-[11px] text-[#C4C6D0]">
                Choose your Player Name and official MU Online class icon (Season 1 – Season 22)
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close Player Profile Dialog"
            className="gaming-btn-secondary inline-flex h-8 w-8 items-center justify-center text-[#C4C6D0] hover:text-white"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Live Identity Preview + Name Input */}
        <div className="border-b border-[#2C2F37] bg-[#14171C] px-5 py-4">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
            <div className="flex items-center gap-3.5">
              <div className="relative h-16 w-16 shrink-0 overflow-hidden rounded-full border-2 border-[#A8C7FA] bg-[#1D2026]">
                <img
                  src={selectedAvatar}
                  alt={selectedClass.name}
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
              </div>
              <div className="min-w-0">
                <div className="truncate font-display text-sm font-bold text-[#E3E2E6]">
                  {nameDraft.trim() || 'DARK_KNIGHT_99'}
                </div>
                <div className="text-xs font-semibold text-[#A8C7FA]">{selectedClass.name}</div>
                <div className="font-mono text-[10px] text-[#C4C6D0]">
                  {selectedClass.evolution} · {selectedClass.season}
                </div>
              </div>
            </div>

            <div className="flex-1 sm:pl-2">
              <label
                htmlFor="player-profile-name-input"
                className="mb-1 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#C4C6D0]"
              >
                <Pencil className="h-3 w-3 text-[#A8C7FA]" aria-hidden="true" />
                Player Name (shown in Profile &amp; Chat)
              </label>
              <input
                id="player-profile-name-input"
                data-testid="player-profile-name-input"
                type="text"
                maxLength={24}
                value={nameDraft}
                onChange={(e) => {
                  setNameDraft(e.target.value);
                  if (error) setError('');
                }}
                placeholder="Enter character or player name"
                className="glow-border-input w-full rounded-xl px-3.5 py-2 text-sm text-[#E3E2E6] placeholder:text-[#8E9099]"
              />
              {error && (
                <p role="alert" className="mt-1 text-[11px] text-[#F28B82]">
                  {error}
                </p>
              )}
            </div>
          </div>
        </div>

        {/* Selectable Class Icon Grid (16 MU Online Season 1-22 Classes) */}
        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
          <div className="mb-2.5 flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-[#C4C6D0]">
            <span>Available Character Class Icons</span>
            <span className="font-mono text-[10px] text-[#A8C7FA]">
              {MU_CHARACTER_CLASSES.length} Classes · S1–S22
            </span>
          </div>

          <div
            role="radiogroup"
            aria-label="MU Online Character Class Icons"
            className="grid grid-cols-2 gap-2.5 sm:grid-cols-4"
          >
            {MU_CHARACTER_CLASSES.map((cls) => {
              const selected = cls.id === selectedClassId;
              const avatar = MU_CLASS_AVATARS[cls.id];
              return (
                <button
                  key={cls.id}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  data-testid={`class-icon-option-${cls.id}`}
                  onClick={() => setSelectedClassId(cls.id)}
                  className={`group flex flex-col items-center rounded-xl border p-2.5 text-center transition-all focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#A8C7FA] ${
                    selected
                      ? 'border-[#A8C7FA] bg-[#004A77]/35 shadow-[0_0_0_1px_rgba(168,199,250,0.45)]'
                      : 'border-[#33363F] bg-[#1D2026] hover:border-[#5D616C] hover:bg-[#272B33]'
                  }`}
                >
                  <div
                    className={`relative h-14 w-14 overflow-hidden rounded-full border-2 transition-colors ${
                      selected ? 'border-[#A8C7FA]' : 'border-[#44474F] group-hover:border-[#8E9099]'
                    }`}
                  >
                    <img
                      src={avatar}
                      alt={cls.name}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover"
                    />
                  </div>
                  <div
                    className={`mt-2 truncate w-full text-xs font-semibold ${
                      selected ? 'text-[#D3E3FD]' : 'text-[#E3E2E6]'
                    }`}
                  >
                    {cls.name}
                  </div>
                  <div className="truncate w-full font-mono text-[9.5px] text-[#9AA0A6]">
                    {cls.season}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Footer Actions */}
        <div className="flex items-center justify-end gap-2.5 border-t border-[#33363F] bg-[#1D2026] px-5 py-3">
          <button
            type="button"
            onClick={onClose}
            className="gaming-btn-secondary px-4 py-2 font-display text-xs font-bold tracking-wider uppercase text-[#E3E2E6]"
          >
            Cancel
          </button>
          <button
            type="submit"
            data-testid="save-player-profile-btn"
            className="gaming-btn-gold inline-flex items-center gap-1.5 px-5 py-2 font-display text-xs font-bold tracking-wider uppercase"
          >
            <Check className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Save Profile</span>
          </button>
        </div>
      </form>
    </div>
  );
};
