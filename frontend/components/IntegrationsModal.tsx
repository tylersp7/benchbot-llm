import React, { useState, useEffect } from 'react';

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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black bg-opacity-50">
      <div className="w-full max-w-lg rounded-lg bg-white p-6 shadow-xl">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-xl font-bold">Data Integrations</h2>
          <button onClick={onClose} className="text-gray-500 hover:text-gray-700">✕</button>
        </div>
        
        <p className="mb-6 text-sm text-gray-600">
          Connect your ad platforms to automatically import performance data.
        </p>

        <div className="space-y-4">
          {AVAILABLE_INTEGRATIONS.map(integration => {
            const connectedSource = sources.find(s => s.type === integration.id);
            const isConnected = !!connectedSource;

            return (
              <div key={integration.id} className="flex items-center justify-between rounded-lg border border-gray-200 p-4">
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
                  className={`rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${ 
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

        <div className="mt-6 flex justify-end">
          <button
            onClick={onClose}
            className="rounded-md border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
