import React, { useMemo, useState } from 'react';
import { ArrowRight, Cloud, HardDrive, LogOut, ShieldCheck, UserCog, X } from 'lucide-react';
import { AccountSource, UserAccount } from '../types';

interface SwitchUserModalProps {
  open: boolean;
  users: UserAccount[];
  currentUser: UserAccount;
  onClose: () => void;
  onSelectUser: (userId: string) => void;
  onOpenProfile: () => void;
  onLogout: () => void;
}

function getSource(user: UserAccount): AccountSource {
  if (user.accountSource === 'Local' || user.accountSource === 'Cloud') {
    return user.accountSource;
  }
  return user.email.endsWith('@local.device') ? 'Local' : 'Cloud';
}

export const SwitchUserModal: React.FC<SwitchUserModalProps> = ({
  open,
  users,
  currentUser,
  onClose,
  onSelectUser,
  onOpenProfile,
  onLogout,
}) => {
  const [sourceFilter, setSourceFilter] = useState<'All' | AccountSource>('All');

  const filteredUsers = useMemo(() => {
    if (sourceFilter === 'All') return users;
    return users.filter((u) => getSource(u) === sourceFilter);
  }, [users, sourceFilter]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1B1F17]/55 dark:bg-black/75 p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Switch active workspace account"
        className="w-full max-w-md rounded-xl border border-[#E6E0D3] bg-[#FCFBF8] dark:border-[#2D3227] dark:bg-[#161813] p-5 shadow-xl space-y-4"
      >
        <div className="flex items-start justify-between gap-3 border-b border-[#EFEAE0] dark:border-[#272B22] pb-3">
          <div>
            <h2 className="font-serif text-[19px] font-semibold text-[#23281E] dark:text-[#F5F2EB]">
              Switch Local or Cloud Account
            </h2>
            <p className="mt-0.5 text-[12px] text-[#6E7166] dark:text-[#9A9E92]">
              Switch between offline device and cloud accounts without losing your store records.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close account switcher"
            className="rounded-lg p-1.5 text-[#6E7166] hover:bg-[#EFEAE0] dark:text-[#9A9E92] dark:hover:bg-[#22261D]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Source Filter Tabs */}
        <div
          role="group"
          aria-label="Filter accounts by Local or Cloud"
          className="grid grid-cols-3 gap-1 rounded-lg bg-[#EFEAE0] dark:bg-[#1D2019] p-1"
        >
          {(['All', 'Cloud', 'Local'] as const).map((src) => (
            <button
              key={src}
              type="button"
              onClick={() => setSourceFilter(src)}
              className={`inline-flex items-center justify-center gap-1.5 rounded-md px-2.5 py-1.5 text-[12px] font-medium transition-colors ${
                sourceFilter === src
                  ? 'bg-[#FCFBF8] text-[#23281E] shadow-xs dark:bg-[#282D22] dark:text-[#F5F2EB]'
                  : 'text-[#6E7166] hover:text-[#23281E] dark:text-[#9A9E92] dark:hover:text-[#F5F2EB]'
              }`}
            >
              {src === 'Cloud' && <Cloud className="h-3.5 w-3.5 text-[#9B7849] dark:text-[#D4AE78]" />}
              {src === 'Local' && <HardDrive className="h-3.5 w-3.5" />}
              <span>{src === 'All' ? 'All Accounts' : src}</span>
            </button>
          ))}
        </div>

        <div className="max-h-[290px] overflow-y-auto divide-y divide-[#EFEAE0] dark:divide-[#272B22] rounded-lg border border-[#E6E0D3] dark:border-[#2D3227]">
          {filteredUsers.map((user) => {
            const isCurrent = user.id === currentUser.id;
            const isSuspended = user.status !== 'Active';
            const src = getSource(user);
            const provider =
              user.providerLabel ||
              (src === 'Local' ? 'This Device (Offline)' : 'HearthLedger Cloud');
            const initials = user.name
              .split(' ')
              .map((part) => part[0])
              .join('')
              .slice(0, 2)
              .toUpperCase();

            return (
              <button
                key={user.id}
                type="button"
                disabled={isCurrent || isSuspended}
                onClick={() => {
                  onSelectUser(user.id);
                  onClose();
                }}
                className={`flex w-full items-center justify-between gap-3 p-3 text-left transition-colors ${
                  isCurrent
                    ? 'bg-[#F8F5EE] dark:bg-[#1D2019]'
                    : isSuspended
                      ? 'opacity-45 cursor-not-allowed'
                      : 'hover:bg-[#F8F5EE] dark:hover:bg-[#1D2019]'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#2C3327] dark:bg-[#22261D] dark:border dark:border-[#34392E] font-serif text-[13px] font-semibold text-[#F5F2EB] dark:text-[#D4AE78]">
                    {initials}
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 text-[13px] font-semibold text-[#23281E] dark:text-[#F5F2EB] truncate">
                      <span className="truncate">{user.name}</span>
                      {user.role === 'Admin' && (
                        <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-[#9B7849] dark:text-[#D4AE78]" />
                      )}
                    </div>
                    <div className="flex items-center gap-1.5 text-[11.5px] text-[#6E7166] dark:text-[#9A9E92] truncate">
                      {src === 'Cloud' ? (
                        <Cloud className="h-3 w-3 shrink-0 text-[#9B7849] dark:text-[#D4AE78]" />
                      ) : (
                        <HardDrive className="h-3 w-3 shrink-0" />
                      )}
                      <span className="truncate">
                        {src} · {user.role} · {provider}
                      </span>
                    </div>
                  </div>
                </div>

                {isCurrent ? (
                  <span className="text-[11.5px] font-semibold text-[#2E5A36] dark:text-[#7BC488] shrink-0">
                    Active
                  </span>
                ) : isSuspended ? (
                  <span className="text-[11.5px] font-medium text-[#B91C1C] dark:text-[#F1B8B3] shrink-0">
                    Suspended
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-[12px] font-medium text-[#8C6D43] dark:text-[#D4AE78] shrink-0">
                    <span>Switch</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <div className="flex items-center justify-between gap-2 pt-1">
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenProfile();
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#DDD6C7] bg-[#F8F5EE] px-3.5 py-2 text-[12px] font-medium text-[#2C3327] hover:bg-[#EFE9DC] dark:border-[#34392E] dark:bg-[#1D2019] dark:text-[#F5F2EB] dark:hover:bg-[#262B20]"
          >
            <UserCog className="h-3.5 w-3.5" />
            <span>My Profile</span>
          </button>

          <button
            type="button"
            onClick={() => {
              onClose();
              onLogout();
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5C9C5] bg-[#FDF7F6] px-3.5 py-2 text-[12px] font-medium text-[#9B3B2B] hover:bg-[#F9EAE8] dark:border-[#7A3832] dark:bg-[#2D1A18] dark:text-[#F1B8B3] dark:hover:bg-[#3A221F]"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>Log Out</span>
          </button>
        </div>
      </div>
    </div>
  );
};
