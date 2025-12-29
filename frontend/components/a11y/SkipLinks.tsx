/**
 * Skip Links Component
 *
 * Provides keyboard-only visible skip links for screen reader users
 * and keyboard navigators to jump to main content areas.
 * WCAG 2.1 AA Success Criterion 2.4.1 (Bypass Blocks)
 */

import React from 'react';

export interface SkipLink {
  id: string;
  label: string;
}

export interface SkipLinksProps {
  links?: SkipLink[];
}

const defaultLinks: SkipLink[] = [
  { id: 'main-content', label: 'Skip to main content' },
  { id: 'main-navigation', label: 'Skip to navigation' },
];

export const SkipLinks: React.FC<SkipLinksProps> = ({ links = defaultLinks }) => {
  return (
    <nav className="skip-links" aria-label="Skip links">
      {links.map((link) => (
        <a
          key={link.id}
          href={`#${link.id}`}
          className="skip-link"
        >
          {link.label}
        </a>
      ))}

      <style jsx>{`
        .skip-links {
          position: absolute;
          top: 0;
          left: 0;
          z-index: 9999;
        }

        .skip-link {
          position: absolute;
          left: -10000px;
          top: auto;
          width: 1px;
          height: 1px;
          overflow: hidden;
          padding: 1rem;
          background: #1e3a5f;
          color: white;
          text-decoration: none;
          font-weight: 600;
          border-radius: 0 0 0.5rem 0;
        }

        .skip-link:focus {
          position: fixed;
          top: 0;
          left: 0;
          width: auto;
          height: auto;
          outline: 2px solid #6366F1;
          outline-offset: 2px;
        }
      `}</style>
    </nav>
  );
};

/**
 * Live Region for screen reader announcements
 * Include once in _app.tsx or layout
 */
export const LiveRegion: React.FC = () => {
  return (
    <>
      {/* Polite announcements */}
      <div
        id="a11y-live-region"
        role="status"
        aria-live="polite"
        aria-atomic="true"
        className="sr-only"
      />

      {/* Assertive announcements */}
      <div
        id="a11y-alert-region"
        role="alert"
        aria-live="assertive"
        aria-atomic="true"
        className="sr-only"
      />

      <style jsx global>{`
        .sr-only {
          position: absolute;
          width: 1px;
          height: 1px;
          padding: 0;
          margin: -1px;
          overflow: hidden;
          clip: rect(0, 0, 0, 0);
          white-space: nowrap;
          border: 0;
        }

        .sr-only-focusable:focus,
        .sr-only-focusable:active {
          position: static;
          width: auto;
          height: auto;
          padding: inherit;
          margin: inherit;
          overflow: visible;
          clip: auto;
          white-space: normal;
        }
      `}</style>
    </>
  );
};

export default SkipLinks;
