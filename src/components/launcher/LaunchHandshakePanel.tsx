import React from 'react';
import { CheckCircle2, ShieldAlert, Terminal } from 'lucide-react';
import type { LaunchHandshakeResponse, ServerProfile } from '../../lib/types';

interface LaunchHandshakePanelProps {
  server: ServerProfile;
  launchResult: LaunchHandshakeResponse;
  onDismiss: () => void;
}

export const LaunchHandshakePanel: React.FC<LaunchHandshakePanelProps> = ({
  server,
  launchResult,
  onDismiss,
}) => {
  return (
    <section
      aria-label="Main.exe Launch Handshake Output"
      className="mx-auto mt-5 w-full max-w-[800px] rounded-sm border border-[#463714] bg-[#091428] p-5 shadow-2xl"
      data-testid="launch-handshake-panel"
    >
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#1E2837] pb-3.5">
        <div className="flex items-center gap-2.5">
          <Terminal
            className={`h-5 w-5 ${launchResult.allowed ? 'text-[#0AC8B9]' : 'text-red-400'}`}
            aria-hidden="true"
          />
          <div>
            <h2 className="font-display text-base font-semibold text-[#F0E6D2]">
              {launchResult.allowed
                ? `Launcher.exe → ${server.config.serverName} (${server.mainExe.executableName}) Spawned`
                : `Launch Blocked by ${server.mainExe.executableName} Requirements`}
            </h2>
            <p className="text-xs text-[#A09B8C]">
              {launchResult.allowed
                ? `Handshake token issued at ${new Date(launchResult.issuedAt).toLocaleTimeString()}`
                : launchResult.reason}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onDismiss}
          className="rounded-sm px-2.5 py-1 text-xs font-medium text-[#A09B8C] hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0AC8B9]"
        >
          Dismiss
        </button>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="space-y-2.5 lg:col-span-5">
          <h3 className="text-xs font-semibold text-[#F0E6D2]">
            Pre-Flight Verification Steps
          </h3>
          <div className="divide-y divide-[#1E2837] rounded-sm border border-[#1E2837] bg-[#010A13]">
            {launchResult.checks.map((step) => (
              <div key={step.id} className="flex items-start gap-2 px-3 py-2 text-xs">
                {step.passed ? (
                  <CheckCircle2
                    className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#0AC8B9]"
                    aria-hidden="true"
                  />
                ) : (
                  <ShieldAlert
                    className="mt-0.5 h-3.5 w-3.5 shrink-0 text-red-400"
                    aria-hidden="true"
                  />
                )}
                <div>
                  <div className="font-medium text-[#F0E6D2]">{step.label}</div>
                  <div className="text-[11px] text-[#A09B8C]">{step.detail}</div>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="space-y-3.5 lg:col-span-7">
          <div>
            <h3 className="mb-1 text-xs font-semibold text-[#F0E6D2]">
              Windows ProcessStartInfo Handoff
            </h3>
            <div className="space-y-1 rounded-sm border border-[#1E2837] bg-[#010A13] p-3 font-mono text-[11px]">
              <div>
                <span className="text-[#A09B8C]">CommandLine: </span>
                <span className="break-all text-[#C8AA6E]">{launchResult.commandLine}</span>
              </div>
              <div>
                <span className="text-[#A09B8C]">WorkingDir: </span>
                <span className="text-[#F0E6D2]">{launchResult.workingDirectory}</span>
              </div>
              <div className="flex flex-wrap gap-x-5 gap-y-0.5">
                <div>
                  <span className="text-[#A09B8C]">NamedMutex: </span>
                  <span className="text-[#F0E6D2]">{launchResult.mutexName}</span>
                </div>
                <div>
                  <span className="text-[#A09B8C]">UAC: </span>
                  <span className="text-[#F0E6D2]">{launchResult.uacElevation}</span>
                </div>
              </div>
            </div>
          </div>

          {launchResult.rootConfigSummary && (
            <div>
              <h3 className="mb-1 text-xs font-semibold text-[#F0E6D2]">
                Client Engine Config ({launchResult.rootConfigSummary.path})
              </h3>
              <div className="grid grid-cols-2 gap-2 rounded-sm border border-[#1E2837] bg-[#010A13] p-2.5 font-mono text-[11px] sm:grid-cols-3">
                <div className="truncate">
                  <span className="text-[#A09B8C]">GraphicsPreset: </span>
                  <span className="text-[#C8AA6E]">
                    {launchResult.rootConfigSummary.presetLabel}
                  </span>
                </div>
                <div className="truncate">
                  <span className="text-[#A09B8C]">FpsTarget: </span>
                  <span className="text-[#F0E6D2]">
                    {launchResult.rootConfigSummary.fpsTarget === 0
                      ? 'Unlimited'
                      : `${launchResult.rootConfigSummary.fpsTarget} FPS`}
                  </span>
                </div>
                <div className="truncate">
                  <span className="text-[#A09B8C]">Renderer: </span>
                  <span className="text-[#F0E6D2]">
                    {launchResult.rootConfigSummary.newEngine ? 'NewEngine=1' : 'Legacy=0'}
                  </span>
                </div>
              </div>
            </div>
          )}

          {launchResult.registryWrites.length > 0 && (
            <div>
              <h3 className="mb-1 text-xs font-semibold text-[#F0E6D2]">
                Registry Writes ({server.mainExe.registryPath})
              </h3>
              <div className="grid grid-cols-2 gap-2 rounded-sm border border-[#1E2837] bg-[#010A13] p-2.5 font-mono text-[11px] sm:grid-cols-3">
                {launchResult.registryWrites.map((reg) => (
                  <div key={reg.valueName} className="truncate">
                    <span className="text-[#A09B8C]">{reg.valueName}: </span>
                    <span className="text-[#F0E6D2]">{String(reg.value || '""')}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
};
