import React, { useState, useEffect, useCallback } from 'react';
import { useIsMobile } from '../hooks/useMediaQuery';
import type { ProviderCategory } from '../lib/provider-registry';

interface ProviderWithStatus {
  id: string;
  name: string;
  category: ProviderCategory;
  icon: string;
  description: string;
  oauthPath: string;
  dataSourceType: string;
  isConnected: boolean;
  status: 'active' | 'error' | 'pending' | 'disconnected';
  lastSyncAt: string | null;
  errorMessage?: string | null;
}

interface CategoryGroup {
  category: ProviderCategory;
  label: string;
  providers: ProviderWithStatus[];
}

interface ProvidersResponse {
  grouped: CategoryGroup[];
  summary: {
    total: number;
    connected: number;
    errors: number;
  };
}

interface IntegrationsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export default function IntegrationsModal({ isOpen, onClose }: IntegrationsModalProps) {
  const isMobile = useIsMobile();
  const [groups, setGroups] = useState<CategoryGroup[]>([]);
  const [summary, setSummary] = useState({ total: 0, connected: 0, errors: 0 });
  const [loading, setLoading] = useState(false);
  const [connecting, setConnecting] = useState<string | null>(null);
  const [expandedCategories, setExpandedCategories] = useState<Set<ProviderCategory>>(
    new Set(['advertising'])
  );

  const fetchProviders = useCallback(async () => {
    try {
      setLoading(true);
      const res = await fetch('/api/integrations/providers');
      if (!res.ok) throw new Error('Failed to fetch providers');
      const data: ProvidersResponse = await res.json();
      setGroups(data.grouped);
      setSummary(data.summary);
    } catch (err) {
      console.error('Failed to fetch providers:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (isOpen) {
      fetchProviders();
    }
  }, [isOpen, fetchProviders]);

  const toggleCategory = (category: ProviderCategory) => {
    setExpandedCategories(prev => {
      const next = new Set(prev);
      if (next.has(category)) {
        next.delete(category);
      } else {
        next.add(category);
      }
      return next;
    });
  };

  const handleConnect = async (provider: ProviderWithStatus) => {
    setConnecting(provider.id);
    try {
      // Redirect to OAuth flow
      const callbackUrl = encodeURIComponent(window.location.href);
      window.location.href = `/api/connect/${provider.oauthPath}/authorize?callback=${callbackUrl}`;
    } catch (err) {
      console.error('Failed to initiate connection:', err);
      setConnecting(null);
    }
  };

  const handleDisconnect = async (provider: ProviderWithStatus) => {
    if (!confirm(`Disconnect ${provider.name}? This will stop data syncing.`)) return;

    setConnecting(provider.id);
    try {
      const res = await fetch('/api/integrations', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ type: provider.dataSourceType }),
      });
      if (!res.ok) throw new Error('Failed to disconnect');
      await fetchProviders();
    } catch (err) {
      console.error('Failed to disconnect:', err);
      alert('Failed to disconnect. Please try again.');
    } finally {
      setConnecting(null);
    }
  };

  const formatLastSync = (timestamp: string | null) => {
    if (!timestamp) return null;
    const date = new Date(timestamp);
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffHours = Math.floor(diffMs / (1000 * 60 * 60));
    const diffDays = Math.floor(diffHours / 24);

    if (diffHours < 1) return 'Just now';
    if (diffHours < 24) return `${diffHours}h ago`;
    if (diffDays < 7) return `${diffDays}d ago`;
    return date.toLocaleDateString();
  };

  if (!isOpen) return null;

  return (
    <div
      className={`fixed inset-0 z-50 ${
        isMobile ? '' : 'flex items-center justify-center'
      } bg-black bg-opacity-50`}
    >
      <div
        className={`bg-white shadow-xl ${
          isMobile
            ? 'h-full w-full flex flex-col animate-slide-up'
            : 'w-full max-w-2xl max-h-[80vh] rounded-lg flex flex-col'
        }`}
      >
        {/* Header */}
        <div
          className={`flex items-center justify-between shrink-0 ${
            isMobile ? 'p-4 border-b border-gray-200' : 'p-6 border-b border-gray-200'
          }`}
        >
          <div>
            <h2 className={`font-bold ${isMobile ? 'text-lg' : 'text-xl'}`}>
              Connect Data Sources
            </h2>
            {summary.connected > 0 && (
              <p className="text-sm text-gray-500 mt-1">
                {summary.connected} of {summary.total} connected
                {summary.errors > 0 && (
                  <span className="text-amber-600 ml-2">
                    ({summary.errors} with errors)
                  </span>
                )}
              </p>
            )}
          </div>
          <button
            onClick={onClose}
            className={`text-gray-500 hover:text-gray-700 ${isMobile ? 'p-2 -mr-2' : ''}`}
            aria-label="Close"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* Content */}
        <div className={`flex-1 overflow-y-auto ${isMobile ? 'p-4' : 'p-6'}`}>
          {loading ? (
            <div className="flex items-center justify-center py-12">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600" />
            </div>
          ) : (
            <div className="space-y-4">
              {groups.map(group => (
                <div key={group.category} className="border border-gray-200 rounded-lg overflow-hidden">
                  {/* Category Header */}
                  <button
                    onClick={() => toggleCategory(group.category)}
                    className="w-full flex items-center justify-between px-4 py-3 bg-gray-50 hover:bg-gray-100 transition-colors"
                  >
                    <div className="flex items-center gap-2">
                      <span className="font-medium text-gray-900">{group.label}</span>
                      <span className="text-sm text-gray-500">
                        ({group.providers.filter(p => p.isConnected).length}/{group.providers.length})
                      </span>
                    </div>
                    <svg
                      className={`w-5 h-5 text-gray-500 transition-transform ${
                        expandedCategories.has(group.category) ? 'rotate-180' : ''
                      }`}
                      fill="none"
                      stroke="currentColor"
                      viewBox="0 0 24 24"
                    >
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                    </svg>
                  </button>

                  {/* Provider List */}
                  {expandedCategories.has(group.category) && (
                    <div className="divide-y divide-gray-100">
                      {group.providers.map(provider => (
                        <div
                          key={provider.id}
                          className={`flex items-center justify-between p-4 ${
                            isMobile ? 'min-h-[72px]' : ''
                          }`}
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <span className="text-2xl shrink-0">{provider.icon}</span>
                            <div className="min-w-0">
                              <h3 className="font-medium text-gray-900">{provider.name}</h3>
                              {provider.isConnected ? (
                                <div className="flex items-center gap-1.5">
                                  <span className="w-2 h-2 rounded-full bg-green-500 shrink-0" />
                                  <span className="text-xs text-green-600">
                                    Active
                                    {provider.lastSyncAt && (
                                      <span className="text-gray-500 ml-1">
                                        · Synced {formatLastSync(provider.lastSyncAt)}
                                      </span>
                                    )}
                                  </span>
                                </div>
                              ) : provider.status === 'error' ? (
                                <div className="flex items-center gap-1.5">
                                  <span className="w-2 h-2 rounded-full bg-amber-500 shrink-0" />
                                  <span className="text-xs text-amber-600 truncate">
                                    Error: {provider.errorMessage || 'Connection failed'}
                                  </span>
                                </div>
                              ) : (
                                <p className="text-xs text-gray-500 truncate">
                                  {provider.description}
                                </p>
                              )}
                            </div>
                          </div>

                          <button
                            onClick={() =>
                              provider.isConnected
                                ? handleDisconnect(provider)
                                : handleConnect(provider)
                            }
                            disabled={connecting === provider.id}
                            className={`shrink-0 ml-3 rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${
                              isMobile ? 'min-h-[44px] min-w-[100px]' : ''
                            } ${
                              provider.isConnected
                                ? 'border border-gray-200 bg-white text-gray-700 hover:bg-gray-50'
                                : 'bg-blue-600 text-white hover:bg-blue-700'
                            } ${connecting === provider.id ? 'opacity-50 cursor-not-allowed' : ''}`}
                          >
                            {connecting === provider.id ? (
                              <span className="flex items-center gap-1.5">
                                <svg
                                  className="animate-spin h-4 w-4"
                                  fill="none"
                                  viewBox="0 0 24 24"
                                >
                                  <circle
                                    className="opacity-25"
                                    cx="12"
                                    cy="12"
                                    r="10"
                                    stroke="currentColor"
                                    strokeWidth="4"
                                  />
                                  <path
                                    className="opacity-75"
                                    fill="currentColor"
                                    d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                                  />
                                </svg>
                                <span>{provider.isConnected ? 'Disconnecting' : 'Connecting'}</span>
                              </span>
                            ) : provider.isConnected ? (
                              'Disconnect'
                            ) : (
                              'Connect'
                            )}
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Footer */}
        <div
          className={`flex justify-end shrink-0 ${
            isMobile ? 'p-4 border-t border-gray-200 pb-safe' : 'p-6 border-t border-gray-200'
          }`}
        >
          <button
            onClick={onClose}
            className={`rounded-md border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 ${
              isMobile ? 'min-h-[44px] w-full' : ''
            }`}
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
