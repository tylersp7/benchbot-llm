/**
 * Scenario Manager Component
 *
 * Modal for saving, loading, and managing budget scenarios.
 */

import React, { useState } from 'react';
import type { SavedScenario } from '@/types/budget-simulator';

interface ScenarioManagerProps {
  scenarios: SavedScenario[];
  canSave: boolean;
  onSave: (name: string, description?: string) => void;
  onLoad: (scenario: SavedScenario) => void;
  onClose: () => void;
  onRefresh: () => void;
}

export function ScenarioManager({
  scenarios,
  canSave,
  onSave,
  onLoad,
  onClose,
  onRefresh,
}: ScenarioManagerProps) {
  const [activeTab, setActiveTab] = useState<'save' | 'load'>('load');
  const [scenarioName, setScenarioName] = useState('');
  const [scenarioDescription, setScenarioDescription] = useState('');
  const [isDeleting, setIsDeleting] = useState<string | null>(null);

  const handleSave = () => {
    if (!scenarioName.trim()) return;
    onSave(scenarioName.trim(), scenarioDescription.trim() || undefined);
    setScenarioName('');
    setScenarioDescription('');
  };

  const handleDelete = async (scenarioId: string) => {
    setIsDeleting(scenarioId);
    try {
      const res = await fetch(`/api/simulator/${scenarioId}`, {
        method: 'DELETE',
      });
      if (res.ok) {
        onRefresh();
      }
    } catch (err) {
      console.error('Delete error:', err);
    } finally {
      setIsDeleting(null);
    }
  };

  const formatDate = (dateStr: string) => {
    return new Date(dateStr).toLocaleDateString(undefined, {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 z-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-lg shadow-xl max-w-lg w-full max-h-[80vh] overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between p-4 border-b border-gray-200">
          <h3 className="text-lg font-semibold text-gray-900">Saved Scenarios</h3>
          <button
            onClick={onClose}
            className="text-gray-500 hover:text-gray-700 text-2xl leading-none"
          >
            ×
          </button>
        </div>

        {/* Tabs */}
        <div className="flex border-b border-gray-200">
          <button
            onClick={() => setActiveTab('load')}
            className={`flex-1 py-3 text-sm font-medium ${
              activeTab === 'load'
                ? 'text-blue-600 border-b-2 border-blue-600'
                : 'text-gray-500 hover:text-gray-700'
            }`}
          >
            Load Scenario
          </button>
          <button
            onClick={() => setActiveTab('save')}
            className={`flex-1 py-3 text-sm font-medium ${
              activeTab === 'save'
                ? 'text-blue-600 border-b-2 border-blue-600'
                : 'text-gray-500 hover:text-gray-700'
            }`}
          >
            Save Current
          </button>
        </div>

        {/* Content */}
        <div className="p-4 overflow-y-auto max-h-[50vh]">
          {activeTab === 'save' ? (
            <div className="space-y-4">
              {!canSave && (
                <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-3 text-sm text-yellow-800">
                  Run a simulation first to save the current scenario.
                </div>
              )}

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Scenario Name *
                </label>
                <input
                  type="text"
                  value={scenarioName}
                  onChange={(e) => setScenarioName(e.target.value)}
                  placeholder="e.g., Q1 Budget Shift to Google"
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm"
                  disabled={!canSave}
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Description (optional)
                </label>
                <textarea
                  value={scenarioDescription}
                  onChange={(e) => setScenarioDescription(e.target.value)}
                  placeholder="Describe the rationale for this scenario..."
                  rows={3}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm resize-none"
                  disabled={!canSave}
                />
              </div>

              <button
                onClick={handleSave}
                disabled={!canSave || !scenarioName.trim()}
                className="w-full py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                Save Scenario
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              {scenarios.length === 0 ? (
                <div className="text-center py-8 text-gray-500">
                  <span className="text-3xl block mb-2">📁</span>
                  <p>No saved scenarios yet</p>
                  <p className="text-sm mt-1">
                    Create your first scenario by adjusting budgets and clicking Save
                  </p>
                </div>
              ) : (
                scenarios.map((scenario) => (
                  <div
                    key={scenario.id}
                    className="p-3 bg-gray-50 rounded-lg border border-gray-200 hover:border-gray-300"
                  >
                    <div className="flex items-start justify-between">
                      <div className="flex-1">
                        <h4 className="font-medium text-gray-900">{scenario.name}</h4>
                        {scenario.description && (
                          <p className="text-sm text-gray-600 mt-0.5">{scenario.description}</p>
                        )}
                        <p className="text-xs text-gray-500 mt-1">
                          {formatDate(scenario.createdAt)} • {scenario.simulationModel}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 ml-3">
                        <button
                          onClick={() => onLoad(scenario)}
                          className="px-3 py-1.5 text-sm bg-blue-600 text-white rounded hover:bg-blue-700"
                        >
                          Load
                        </button>
                        <button
                          onClick={() => handleDelete(scenario.id)}
                          disabled={isDeleting === scenario.id}
                          className="px-2 py-1.5 text-sm text-red-600 hover:bg-red-50 rounded disabled:opacity-50"
                        >
                          {isDeleting === scenario.id ? '...' : '🗑️'}
                        </button>
                      </div>
                    </div>

                    {/* Quick stats */}
                    <div className="flex items-center gap-4 mt-2 text-xs text-gray-500">
                      <span>
                        {scenario.proposedAllocation.length} platforms
                      </span>
                      <span>
                        ${scenario.proposedAllocation
                          .reduce((sum, p) => sum + p.budget, 0)
                          .toLocaleString(undefined, { maximumFractionDigits: 0 })} total
                      </span>
                      {scenario.isApplied && (
                        <span className="text-green-600">✓ Applied</span>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default ScenarioManager;
