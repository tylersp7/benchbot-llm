import React, { useState, useEffect } from 'react';
import { useIsMobile } from '../hooks/useMediaQuery';

interface DataSource {
  id: string;
  type: string;
  status: string;
  last_synced_at: string;
}

interface IntegrationsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const AVAILABLE_INTEGRATIONS = [
  { id: 'google_ads', name: 'Google Ads', icon: '🔍' },
  { id: 'facebook_ads', name: 'Meta Ads', icon: '📘' },
  { id: 'linkedin_ads', name: 'LinkedIn Ads', icon: '💼' },
];

export default function IntegrationsModal({ isOpen, onClose }: IntegrationsModalProps) {
  const isMobile = useIsMobile();
  const [sources, setSources] = useState<DataSource[]>([]);
  const [loading, setLoading] = useState(false);

  const fetchSources = async () => {
    try {
      const res = await fetch('/api/integrations');
      const data = await res.json();
      if (data.sources) setSources(data.sources);
    } catch (err) {
      console.error(err);
    }
  };

  useEffect(() => {
    if (isOpen) fetchSources();
  }, [isOpen]);

  const handleConnect = async (type: string) => {
    setLoading(true);
    try {
      // Mock delay
      await new Promise(resolve => setTimeout(resolve, 1000));
      await fetch('/api/integrations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ type, config: { mock: true } }),
      });
      await fetchSources();
    } catch (err) {
      alert('Failed to connect');
    } finally {
      setLoading(false);
    }
  };

  const handleDisconnect = async (type: string) => {
    if (!confirm('Are you sure?')) return;
    setLoading(true);
    try {
      await fetch('/api/integrations', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ type }),
      });
      await fetchSources();
    } catch (err) {
      alert('Failed to disconnect');
    } finally {
      setLoading(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className={`fixed inset-0 z-50 ${isMobile ? '' : 'flex items-center justify-center'} bg-black bg-opacity-50`}>
      <div className={`bg-white shadow-xl ${
        isMobile
          ? 'h-full w-full flex flex-col animate-slide-up'
          : 'w-full max-w-lg rounded-lg p-6'
      }`}>
        {/* Header */}
        <div className={`flex items-center justify-between ${isMobile ? 'p-4 border-b border-gray-200' : 'mb-4'}`}>
          <h2 className={`font-bold ${isMobile ? 'text-lg' : 'text-xl'}`}>Data Integrations</h2>
          <button
            onClick={onClose}
            className={`text-gray-500 hover:text-gray-700 ${isMobile ? 'p-2 -mr-2' : ''}`}
          >
            ✕
          </button>
        </div>
        
        {/* Content */}
        <div className={`${isMobile ? 'flex-1 overflow-y-auto p-4' : ''}`}>
          <p className={`text-sm text-gray-600 ${isMobile ? 'mb-4' : 'mb-6'}`}>
            Connect your ad platforms to automatically import performance data.
          </p>

          <div className="space-y-4">
            {AVAILABLE_INTEGRATIONS.map(integration => {
              const connectedSource = sources.find(s => s.type === integration.id);
              const isConnected = !!connectedSource;

              return (
                <div key={integration.id} className={`flex items-center justify-between rounded-lg border border-gray-200 p-4 ${isMobile ? 'min-h-touch' : ''}`}>
                  <div className="flex items-center gap-3">
                    <span className="text-2xl">{integration.icon}</span>
                    <div>
                      <h3 className="font-medium text-gray-900">{integration.name}</h3>
                      {isConnected && (
                        <p className="text-xs text-green-600">
                          ● Active (Synced: {new Date(connectedSource.last_synced_at).toLocaleDateString()})
                        </p>
                      )}
                    </div>
                  </div>
                  <button
                    onClick={() => isConnected ? handleDisconnect(integration.id) : handleConnect(integration.id)}
                    disabled={loading}
                    className={`rounded-md px-3 py-1.5 text-sm font-medium transition-colors min-h-touch ${
                      isConnected
                        ? 'border border-red-200 bg-red-50 text-red-700 hover:bg-red-100'
                        : 'bg-blue-600 text-white hover:bg-blue-700'
                    }`}
                  >
                    {loading ? '...' : isConnected ? 'Disconnect' : 'Connect'}
                  </button>
                </div>
              );
            })}
          </div>
        </div>

        {/* Footer */}
        <div className={`flex justify-end ${isMobile ? 'p-4 border-t border-gray-200 pb-safe' : 'mt-6'}`}>
          <button
            onClick={onClose}
            className={`rounded-md border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 ${isMobile ? 'min-h-touch w-full' : ''}`}
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
