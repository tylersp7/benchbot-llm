import React, { useState, useEffect } from 'react';

interface ProgressiveDisclosureProps {
  /**
   * The simplified/basic content to show by default
   */
  basicContent: React.ReactNode;
  
  /**
   * The advanced content to show when toggled
   */
  advancedContent: React.ReactNode;
  
  /**
   * Label for the toggle button
   */
  toggleLabel?: string;
  
  /**
   * Persist user preference to localStorage
   */
  persistKey?: string;
  
  /**
   * Support text shown when toggled off
   */
  supportText?: string;
}

/**
 * Progressive Disclosure Component
 * 
 * Implements spec requirement: "Let curious users see more without overwhelming"
 * - UI toggles: "Show More Details" → reveal confidence intervals
 * - Tabs: Basic vs. Advanced view (state saved in localStorage)
 * - Support copy: "Advanced mode available when you're ready"
 */
export const ProgressiveDisclosure: React.FC<ProgressiveDisclosureProps> = ({
  basicContent,
  advancedContent,
  toggleLabel = 'Show advanced details',
  persistKey = 'app.advancedMode',
  supportText = 'Advanced mode available when you\'re ready.',
}) => {
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [isMounted, setIsMounted] = useState(false);

  // Restore preference from localStorage on mount
  useEffect(() => {
    const saved = localStorage.getItem(persistKey);
    if (saved) {
      setShowAdvanced(JSON.parse(saved));
    }
    setIsMounted(true);
  }, [persistKey]);

  // Persist preference to localStorage
  useEffect(() => {
    if (isMounted) {
      localStorage.setItem(persistKey, JSON.stringify(showAdvanced));
    }
  }, [showAdvanced, persistKey, isMounted]);

  return (
    <div>
      {/* Main Content */}
      <div>
        {showAdvanced ? advancedContent : basicContent}
      </div>

      {/* Toggle Button */}
      <button
        onClick={() => setShowAdvanced(!showAdvanced)}
        className="mt-4 inline-flex items-center gap-2 text-sm font-medium text-blue-600 hover:text-blue-800 hover:underline transition-colors"
      >
        {showAdvanced ? (
          <>
            <span>← Hide details</span>
            <span className="text-lg">▲</span>
          </>
        ) : (
          <>
            <span>{toggleLabel}</span>
            <span className="text-lg">▼</span>
          </>
        )}
      </button>

      {/* Support Text */}
      {!showAdvanced && supportText && (
        <p className="text-xs text-gray-500 mt-2 italic">
          {supportText}
        </p>
      )}
    </div>
  );
};

/**
 * Tabbed variant for side-by-side Basic/Advanced views
 */
interface ProgressiveDisclosureTabbedProps {
  basicContent: React.ReactNode;
  advancedContent: React.ReactNode;
  persistKey?: string;
}

export const ProgressiveDisclosureTabbed: React.FC<ProgressiveDisclosureTabbedProps> = ({
  basicContent,
  advancedContent,
  persistKey = 'app.advancedTab',
}) => {
  const [activeTab, setActiveTab] = useState<'basic' | 'advanced'>('basic');
  const [isMounted, setIsMounted] = useState(false);

  // Restore preference from localStorage on mount
  useEffect(() => {
    const saved = localStorage.getItem(persistKey);
    if (saved) {
      setActiveTab(JSON.parse(saved));
    }
    setIsMounted(true);
  }, [persistKey]);

  // Persist preference to localStorage
  useEffect(() => {
    if (isMounted) {
      localStorage.setItem(persistKey, JSON.stringify(activeTab));
    }
  }, [activeTab, persistKey, isMounted]);

  return (
    <div>
      {/* Tab Navigation */}
      <div className="flex gap-2 border-b border-gray-200 mb-4">
        <button
          onClick={() => setActiveTab('basic')}
          className={`px-4 py-2 font-medium text-sm border-b-2 transition-colors ${
            activeTab === 'basic'
              ? 'border-blue-600 text-blue-600'
              : 'border-transparent text-gray-600 hover:text-gray-800'
          }`}
        >
          Basic View
        </button>
        <button
          onClick={() => setActiveTab('advanced')}
          className={`px-4 py-2 font-medium text-sm border-b-2 transition-colors ${
            activeTab === 'advanced'
              ? 'border-blue-600 text-blue-600'
              : 'border-transparent text-gray-600 hover:text-gray-800'
          }`}
        >
          Advanced View
        </button>
      </div>

      {/* Tab Content */}
      <div>
        {activeTab === 'basic' ? basicContent : advancedContent}
      </div>
    </div>
  );
};
