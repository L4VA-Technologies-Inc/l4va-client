import { Link, useRouter } from '@tanstack/react-router';
import React, { useCallback, useState, useEffect, useRef } from 'react';
import { Menu, Bell, X } from 'lucide-react';
import { useCounts, useNotifications } from '@novu/react';

import { DropdownMenu, DropdownMenuTrigger, DropdownMenuContent } from '@/components/ui/dropdown-menu';
import { ConnectButton } from '@/components/ConnectButton';
import { MenuDrawer } from '@/components/MenuDrawer';
import { useAuth } from '@/lib/auth/auth';
import { useModal, useModalControls } from '@/lib/modals/modal.context';
import { ChainType } from '@/utils/types';
import { cn } from '@/lib/utils';
import CardanoIcon from '@/icons/cardano.svg?react';
import RobinhoodIcon from '@/icons/robinhood.svg?react';
import { LavaSteelSelect } from '@/components/shared/LavaSelect.jsx';
import { useCurrency } from '@/hooks/useCurrency';
import { useNetwork } from '@/hooks/useNetwork';
import { clickableProps } from '@/utils/a11y';

const navLinks = [
  { to: '/tokens', label: 'Tokens', isAuth: false },
  { to: '/create-ai', label: 'Create', isAuth: true },
  { to: '/vaults?tab=contribution', label: 'Contribute', isAuth: false, hideOnRobinhood: true },
  { to: '/vaults?tab=acquire', label: 'Acquire', isAuth: false },
  { to: '/vaults?tab=govern', label: 'Govern', isAuth: false },
  { to: '/compete', label: 'Compete', isAuth: false },
  { to: '/rewards', label: 'Rewards', isAuth: true },
];

const NavLink = React.memo(({ to, label, onClick }) => (
  <Link
    activeProps={{ className: 'text-orange-500' }}
    className="font-medium hover:text-orange-500 transition-colors"
    to={to}
    onClick={onClick}
  >
    {label}
  </Link>
));
NavLink.displayName = 'NavLink';

export const Header = () => {
  const { isAuthenticated } = useAuth();
  const { activeModalData } = useModal();
  const { openModal } = useModalControls();
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isNotificationsOpen, setIsNotificationsOpen] = useState(false);
  const { currency: selectedCurrency, updateCurrency } = useCurrency();
  const { network: selectedNetwork, updateNetwork, isRobinHood, isCardano } = useNetwork();

  // Robinhood launches are acquire-only, so there is nothing to contribute to.
  const visibleNavLinks = isRobinHood ? navLinks.filter(link => !link.hideOnRobinhood) : navLinks;

  const currencyOptions = [
    ...(isRobinHood ? [] : [{ label: 'ADA', value: 'ada' }]),
    { label: 'USD', value: 'usdt' },
    ...(isCardano ? [] : [{ label: 'ETH', value: 'eth' }]),
  ];

  const networkOptions = [
    {
      label: 'Cardano',
      value: ChainType.CARDANO,
      icon: <CardanoIcon className="w-4 h-4 flex-shrink-0 text-white" />,
    },
    {
      label: 'Robinhood',
      value: ChainType.ROBINHOOD,
      icon: <RobinhoodIcon className="w-4 h-4 flex-shrink-0 text-white" />,
    },
  ];

  const { notifications, fetching, readAll, hasMore, isLoading, fetchMore, refetch } = useNotifications();
  const observerTarget = useRef(null);
  const router = useRouter();

  const { counts } = useCounts({
    filters: [{ read: false }],
  });

  const unreadCount = counts?.[0]?.count ?? 0;

  useEffect(() => {
    const observer = new IntersectionObserver(
      entries => {
        if (entries[0].isIntersecting && hasMore && !isLoading) {
          fetchMore();
        }
      },
      { threshold: 0.5 }
    );

    if (observerTarget.current) {
      observer.observe(observerTarget.current);
    }

    return () => observer.disconnect();
  }, [hasMore, isLoading, fetchMore]);

  //const hasBannerShownRef = useRef(false);

  // banner modal for future releases
  // useEffect(() => {
  //   let timer;
  //   if (isAuthenticated && !activeModalData && !hasBannerShownRef.current) {
  //     timer = setTimeout(() => {
  //       hasBannerShownRef.current = true;
  //
  //       openModal('BannerModal');
  //     }, 5000);
  //   }
  //
  //   return () => {
  //     if (timer) {
  //       clearTimeout(timer);
  //     }
  //   };
  // }, [isAuthenticated, activeModalData, openModal]);

  const handleNavClick = useCallback(
    (to, e, isAuth) => {
      if (!isAuthenticated && isAuth) {
        e.preventDefault();
        openModal('LoginModal');
      }
    },
    [isAuthenticated, openModal]
  );

  const handleNotificationClick = notification => {
    const { vaultId, proposalId } = notification?.data || {};
    // Governance notifications open the proposal; older ones carry only the vault, so they land on
    // its Governance tab (navigating to the bare vault URL did nothing when already on that page).
    const isGovernance = /proposal|vote|governance/i.test(`${notification?.subject} ${notification?.body}`);
    if (proposalId) {
      router.navigate({ to: '/proposals/$id', params: { id: proposalId } });
    } else if (vaultId) {
      router.navigate({
        to: '/vaults/$id',
        params: { id: vaultId },
        search: isGovernance ? { tab: 'Governance' } : {},
      });
    } else {
      return;
    }
    setIsNotificationsOpen(false);
  };

  const toggleMobileMenu = () => setIsMobileMenuOpen(!isMobileMenuOpen);
  const closeMobileMenu = () => setIsMobileMenuOpen(false);

  const renderNotifications = () => {
    return (
      isAuthenticated && (
        <>
          {isNotificationsOpen && (
            <div className="fixed inset-0 z-[999] bg-black/60 backdrop-blur-sm" aria-hidden="true" />
          )}
          <DropdownMenu
            open={isNotificationsOpen}
            onOpenChange={open => {
              setIsNotificationsOpen(open);
              if (open) {
                refetch?.();
                readAll();
              }
            }}
          >
            <DropdownMenuTrigger asChild>
              <button
                className="p-2 rounded-full hover:bg-steel-850 transition-colors relative"
                aria-label="Show notifications"
              >
                <Bell className="w-6 h-6" />
                {unreadCount > 0 && <span className="absolute top-1 right-1 w-2 h-2 bg-orange-500 rounded-full" />}
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent
              align="end"
              collisionPadding={16}
              className="z-[1000] w-[calc(100vw-32px)] sm:w-[380px] p-4 bg-steel-950 border-0 shadow-xl mt-2 max-h-[calc(100dvh-var(--header-height)-24px)] sm:max-h-[min(500px,calc(100dvh-var(--header-height)-24px))] overflow-y-auto"
            >
              <div className="flex w-full justify-between items-center mb-4">
                <h3 className="font-bold">Notifications</h3>
                <button
                  className="p-2 rounded-full hover:bg-steel-850 transition-colors relative mr-2"
                  aria-label="Hide notifications"
                  onClick={() => {
                    setIsNotificationsOpen(false);
                  }}
                >
                  <X className="w-6 h-6 text-gray-400" />
                </button>
              </div>
              <div className="flex flex-col gap-2">
                {fetching && notifications?.length === 0 && <div className="text-dark-100">Loading...</div>}
                {notifications?.map(n => (
                  <div
                    key={n.id}
                    className="cursor-pointer rounded-xl p-4 bg-steel-900 hover:bg-steel-800 transition focus-visible:outline-2 focus-visible:outline-orange-500"
                    {...clickableProps(() => handleNotificationClick(n))}
                  >
                    <div className="font-medium text-white">{n.subject || 'No subject'}</div>
                    <div className="text-base text-dark-100">{n.body || 'No message'}</div>
                    <div className="text-sm mt-1 text-dark-100 opacity-70">
                      {new Date(n.createdAt).toLocaleString()}
                    </div>
                  </div>
                ))}
                {!fetching && notifications?.length === 0 && <div className="text-dark-100">No notifications yet</div>}
                {hasMore && (
                  <div ref={observerTarget} className="h-10 flex items-center justify-center">
                    {isLoading && <div className="text-dark-100">Loading more...</div>}
                  </div>
                )}
              </div>
            </DropdownMenuContent>
          </DropdownMenu>
        </>
      )
    );
  };

  return (
    <header
      className={cn(
        'h-[var(--header-height)] flex items-center fixed top-0 left-0 right-0 z-50 border-b border-steel-900/50',
        !activeModalData && 'backdrop-blur-md'
      )}
      style={
        activeModalData
          ? { backgroundColor: 'color-mix(in srgb, var(--color-primary-background) 85%, transparent)' }
          : undefined
      }
    >
      <div className="container mx-auto px-4 xl:px-0">
        <nav className="flex items-center justify-between">
          <Link to="/" className="flex shrink-0 items-center gap-2 active" data-status="active" aria-current="page">
            <img
              src="/assets/l4va-brand-logo.png"
              alt="L4VA"
              width={86}
              height={32}
              className="h-8 w-[86px] max-w-none shrink-0 object-contain"
            />
          </Link>
          <div className="flex w-full items-center">
            <div className="hidden lg:flex items-center gap-8 ml-[56px]">
              {visibleNavLinks.map(link => (
                <NavLink
                  key={link.to}
                  to={link.to}
                  label={link.label}
                  onClick={e => handleNavClick(link.to, e, link.isAuth)}
                />
              ))}
            </div>
            <div className="flex-1" />
            <div className="flex gap-2">
              <div className="hidden lg:block">
                <LavaSteelSelect
                  options={networkOptions}
                  value={selectedNetwork}
                  disabled={isAuthenticated}
                  onChange={val => {
                    updateNetwork(val);
                    // ADA isn't available on Robinhood and ETH isn't on Cardano —
                    // swap to the network's native currency in the same tick to avoid
                    // the select briefly falling back to "Select an option".
                    if (val === ChainType.ROBINHOOD && selectedCurrency === 'ada') {
                      updateCurrency('eth');
                    } else if (val === ChainType.CARDANO && selectedCurrency === 'eth') {
                      updateCurrency('ada');
                    }
                  }}
                />
              </div>
              <div className="hidden lg:block">
                <LavaSteelSelect
                  options={currencyOptions}
                  value={selectedCurrency}
                  onChange={val => {
                    updateCurrency(val);
                  }}
                />
              </div>
              {renderNotifications()}
              <ConnectButton />
              <button
                className={cn('p-2 rounded-full hover:bg-steel-850 transition-colors lg:hidden flex')}
                aria-label="Toggle mobile menu"
                onClick={toggleMobileMenu}
              >
                <Menu className="w-6 h-6" />
              </button>
            </div>
          </div>
          <MenuDrawer
            navLinks={visibleNavLinks}
            isOpen={isMobileMenuOpen}
            onClose={closeMobileMenu}
            onNavClick={handleNavClick}
          />
        </nav>
      </div>
    </header>
  );
};
