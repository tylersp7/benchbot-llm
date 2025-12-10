import React, { useState, useEffect } from 'react';

interface ExcelConfig {
  themeColor?: string;
  sections?: {
    meta?: boolean;
    kpis?: boolean;
    forecasts?: boolean;
    recommendations?: boolean;
    quality?: boolean;
  };
}

interface ExcelSettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export default function ExcelSettingsModal({ isOpen, onClose }: ExcelSettingsModalProps) {
  const [config, setConfig] = useState<ExcelConfig>({
    themeColor: '#FFEFF6',
    sections: {
      meta: true,
      kpis: true,
      forecasts: true,
      recommendations: true,
      quality: true,
    }
  });
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (isOpen) {
      fetch('/api/org/settings')
        .then(res => res.json())
        .then(data => {
          if (data.settings?.excel_config) {
            setConfig(prev => ({
              ...prev,
              ...data.settings.excel_config,
              sections: { ...prev.sections, ...data.settings.excel_config.sections }
            }));
          }
        })
        .catch(err => console.error("Failed to load settings", err));
    }
  }, [isOpen]);

  const handleSave = async () => {
    setLoading(true);
    try {
      await fetch('/api/org/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ excel_config: config }),
      });
      onClose();
    } catch (err) {
      alert('Failed to save settings');
    } finally {
      setLoading(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black bg-opacity-50">
      <div className="w-full max-w-md rounded-lg bg-white p-6 shadow-xl">
        <h2 className="mb-4 text-xl font-bold">Excel Export Settings</h2>
        
        <div className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700">Header Theme Color</label>
            <div className="mt-2 flex items-center gap-2">
              <input
                type="color"
                value={config.themeColor}
                onChange={e => setConfig({ ...config, themeColor: e.target.value })}
                className="h-10 w-20 rounded border p-1"
              />
              <span className="text-sm text-gray-500">{config.themeColor}</span>
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">Include Sections</label>
            <div className="space-y-2">
              {['meta', 'kpis', 'forecasts', 'recommendations', 'quality'].map(section => (
                <label key={section} className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={config.sections?.[section as keyof typeof config.sections] !== false}
                    onChange={e => setConfig({
                      ...config,
                      sections: {
                        ...config.sections,
                        [section]: e.target.checked
                      }
                    })}
                    className="rounded border-gray-300 text-blue-600"
                  />
                  <span className="text-sm capitalize text-gray-700">{section}</span>
                </label>
              ))}
            </div>
          </div>
        </div>

        <div className="mt-6 flex justify-end space-x-3">
          <button
            onClick={onClose}
            className="rounded-md border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
          >
            Cancel
          </button>
          <button
            onClick={handleSave}
            disabled={loading}
            className="rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
          >
            {loading ? 'Saving...' : 'Save Settings'}
          </button>
        </div>
      </div>
    </div>
  );
}
