import React from 'react';

interface MuWingedCrestProps {
  compact?: boolean;
}

export const ZENDA_MU_LOGO_SRC = '/assets/aistudio/Caballero_Alado_del_Emblema_ZENDA_MU_eceffcc0.png';

export const MuWingedCrest: React.FC<MuWingedCrestProps> = ({ compact = false }) => {
  return (
    <div className="flex shrink-0 items-center gap-2 select-none">
      <img
        src={ZENDA_MU_LOGO_SRC}
        alt="Zenda MU Logo"
        width={compact ? 42 : 52}
        height={compact ? 42 : 52}
        className={`shrink-0 object-contain drop-shadow-[0_2px_6px_rgba(0,0,0,0.45)] ${
          compact ? 'h-10 w-10' : 'h-12 w-12'
        }`}
      />
      <div className="leading-none">
        <div className="font-display text-xs font-bold tracking-[0.14em] text-[#E3E2E6] sm:text-sm">
          ZENDA <span className="text-[#FDD663]">MU</span>
        </div>
        <div className="font-display text-[8px] font-semibold tracking-[0.22em] text-[#81C995]">
          ONLINE
        </div>
      </div>
    </div>
  );
};
