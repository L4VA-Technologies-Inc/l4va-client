// Dev-only mock data for previewing the Vesting page without a wallet or API.
// Used only when running `vite dev` with `?demo` in the URL.

const DAY = 24 * 60 * 60 * 1000;

const position = ({ id, startDaysAgo, days = 28, vested, unlockedRatio, claimed, status = 'active' }) => {
  const now = Date.now();
  const start = now - startDaysAgo * DAY;
  const end = start + days * DAY;
  const isActive = status === 'active';
  const timeRatio = Math.min(1, Math.max(0, (now - start) / (end - start)));
  const unlocked = Math.floor(vested * (unlockedRatio ?? timeRatio));
  const remaining = Math.max(0, vested - unlocked);
  const daysLeft = Math.max(0, Math.ceil((end - now) / DAY));
  return {
    vestingId: id,
    epochId: `epoch-${id}`,
    epochNumber: 0,
    totalAmount: vested * 2,
    vestedAmount: vested,
    unlockedAmount: unlocked,
    claimedAmount: claimed,
    releasedAmount: unlocked,
    remainingAmount: remaining,
    startDate: new Date(start).toISOString(),
    endDate: new Date(end).toISOString(),
    unlockDate: isActive ? null : new Date(end).toISOString(),
    vestingDuration: days,
    status,
    isActive,
    isCompleted: !isActive && claimed >= unlocked,
    isCancelled: status === 'cancelled',
    hasStarted: true,
    hasEnded: !isActive,
    isUpcoming: false,
    progressPercentage: timeRatio * 100,
    daysUntilUnlock: isActive ? daysLeft : 0,
    nextRelease: isActive && remaining > 0 ? { amount: Math.floor(remaining / Math.max(1, daysLeft)), date: '' } : null,
  };
};

export const getDemoVestingSummary = () => {
  const positions = [
    position({ id: 'p1', startDaysAgo: 60, vested: 8400, unlockedRatio: 1, claimed: 8400, status: 'fully_unlocked' }),
    position({
      id: 'p2',
      startDaysAgo: 46,
      vested: 6200,
      unlockedRatio: 0.82,
      claimed: 3000,
      status: 'fully_unlocked',
    }),
    position({ id: 'p3', startDaysAgo: 39, vested: 3100, unlockedRatio: 0.31, claimed: 0, status: 'cancelled' }),
    position({ id: 'p4', startDaysAgo: 18, vested: 5400, claimed: 1500 }),
    position({ id: 'p5', startDaysAgo: 11, vested: 4800, claimed: 0 }),
    position({ id: 'p6', startDaysAgo: 4, vested: 7200, claimed: 0 }),
  ];
  return { walletAddress: 'demo', positions };
};
