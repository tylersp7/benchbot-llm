/**
 * Mobile Header
 *
 * Slim 48px header for mobile dashboard.
 * Features: org logo, centered title, optional back button, safe area handling.
 */

import React from 'react';
import { useBrandSettings } from '../../hooks/useBrandSettings';

interface MobileHeaderProps {
  title: string;
  onBack?: () => void;
  onMenuOpen?: () => void;
  rightAction?: React.ReactNode;
  className?: string;
  showLogo?: boolean;
}

/**
 * Back arrow icon
 */
const BackIcon = () => (
  <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
    <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 19.5L8.25 12l7.5-7.5" />
  </svg>
);

/**
 * Hamburger menu icon
 */
const MenuIcon = () => (
  <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
    <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 6.75h16.5M3.75 12h16.5m-16.5 5.25h16.5" />
  </svg>
);

/**
 * Mobile Header Component
 */
export const MobileHeader: React.FC<MobileHeaderProps> = ({
  title,
  onBack,
  onMenuOpen,
  rightAction,
  className = '',
  showLogo = false,
}) => {
  const { settings } = useBrandSettings();

  return (
    <header
      className={`
        fixed top-0 left-0 right-0 z-50
        bg-white border-b border-gray-200
        ${className}
      `}
    >
      {/* Safe area spacer for notched devices */}
      <div className="h-safe-top bg-white" />

      {/* Header content */}
      <div className="flex items-center h-mobile-header px-2">
        {/* Left section: back button, menu button, logo, or spacer */}
        <div className="w-12 flex-shrink-0 flex items-center">
          {onBack ? (
            <button
              onClick={onBack}
              className="flex items-center justify-center w-10 h-10 -ml-1
                         text-gray-600 active:text-gray-900 active:bg-gray-100
                         rounded-full transition-colors"
              aria-label="Go back"
            >
              <BackIcon />
            </button>
          ) : onMenuOpen ? (
            <button
              onClick={onMenuOpen}
              className="flex items-center justify-center w-10 h-10 -ml-1
                         text-gray-600 active:text-gray-900 active:bg-gray-100
                         rounded-full transition-colors"
              aria-label="Open menu"
            >
              <MenuIcon />
            </button>
          ) : showLogo && settings.logo_url ? (
            <img
              src={settings.logo_url}
              alt="Organization logo"
              className="h-6 w-auto max-w-[40px] object-contain"
            />
          ) : null}
        </div>

        {/* Center: title */}
        <h1 className="flex-1 text-center text-lg font-semibold text-gray-900 truncate">
          {title}
        </h1>

        {/* Right section: optional action or spacer */}
        <div className="w-12 flex-shrink-0 flex justify-end">
          {rightAction}
        </div>
      </div>
    </header>
  );
};

export default MobileHeader;
