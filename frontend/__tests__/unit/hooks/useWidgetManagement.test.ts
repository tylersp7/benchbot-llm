/**
 * @jest-environment jsdom
 */

/**
 * Tests for useWidgetManagement hook
 *
 * This hook manages widget state including:
 * - Widget selection (addedWidgets)
 * - Layout ordering (layoutOrder)
 * - Widget status tracking (loading/error states)
 * - localStorage persistence
 */

import { renderHook, act } from '@testing-library/react';
import { useWidgetManagement } from '../../../hooks/useWidgetManagement';

// Mock localStorage
const localStorageMock = (() => {
  let store: Record<string, string> = {};
  return {
    getItem: jest.fn((key: string) => store[key] || null),
    setItem: jest.fn((key: string, value: string) => {
      store[key] = value;
    }),
    clear: jest.fn(() => {
      store = {};
    }),
    removeItem: jest.fn((key: string) => {
      delete store[key];
    }),
  };
})();

Object.defineProperty(window, 'localStorage', { value: localStorageMock });

// Mock fetch for API persistence
global.fetch = jest.fn(() =>
  Promise.resolve({
    ok: true,
    json: () => Promise.resolve({}),
  })
) as jest.Mock;

describe('useWidgetManagement', () => {
  beforeEach(() => {
    localStorageMock.clear();
    jest.clearAllMocks();
  });

  describe('initialization', () => {
    it('should initialize with default widgets', () => {
      const { result } = renderHook(() => useWidgetManagement());

      expect(result.current.addedWidgets).toEqual([
        'ad_performance_overview',
        'simplified_forecast',
        'simplified_recommendations',
      ]);
      expect(result.current.layoutOrder).toEqual([
        'ad_performance_overview',
        'simplified_forecast',
        'simplified_recommendations',
      ]);
    });

    it('should initialize with custom default widgets', () => {
      const customDefaults = ['widget_a', 'widget_b'];
      const { result } = renderHook(() =>
        useWidgetManagement({ defaultWidgets: customDefaults })
      );

      expect(result.current.addedWidgets).toEqual(customDefaults);
    });

    it('should hydrate from localStorage if available', () => {
      const storedWidgets = ['widget_1', 'widget_2'];
      localStorageMock.setItem(
        'benchbot.simplified.widgets',
        JSON.stringify(storedWidgets)
      );

      const { result } = renderHook(() => useWidgetManagement());

      // Wait for useEffect to run
      expect(localStorageMock.getItem).toHaveBeenCalledWith(
        'benchbot.simplified.widgets'
      );
    });
  });

  describe('toggleWidget', () => {
    it('should add a widget when not present', () => {
      const { result } = renderHook(() =>
        useWidgetManagement({ defaultWidgets: ['widget_a'] })
      );

      act(() => {
        result.current.toggleWidget('widget_b');
      });

      expect(result.current.addedWidgets).toContain('widget_b');
      expect(result.current.layoutOrder).toContain('widget_b');
    });

    it('should remove a widget when already present', () => {
      const { result } = renderHook(() =>
        useWidgetManagement({ defaultWidgets: ['widget_a', 'widget_b'] })
      );

      act(() => {
        result.current.toggleWidget('widget_b');
      });

      expect(result.current.addedWidgets).not.toContain('widget_b');
      expect(result.current.layoutOrder).not.toContain('widget_b');
    });

    it('should not exceed maxWidgets limit', () => {
      const { result } = renderHook(() =>
        useWidgetManagement({
          defaultWidgets: ['w1', 'w2', 'w3'],
          maxWidgets: 3,
        })
      );

      act(() => {
        result.current.toggleWidget('w4');
      });

      expect(result.current.addedWidgets).toHaveLength(3);
      expect(result.current.addedWidgets).not.toContain('w4');
    });
  });

  describe('moveWidget', () => {
    it('should move widget up in order', () => {
      const { result } = renderHook(() =>
        useWidgetManagement({ defaultWidgets: ['w1', 'w2', 'w3'] })
      );

      act(() => {
        result.current.moveWidget('w2', 'up');
      });

      expect(result.current.layoutOrder).toEqual(['w2', 'w1', 'w3']);
    });

    it('should move widget down in order', () => {
      const { result } = renderHook(() =>
        useWidgetManagement({ defaultWidgets: ['w1', 'w2', 'w3'] })
      );

      act(() => {
        result.current.moveWidget('w2', 'down');
      });

      expect(result.current.layoutOrder).toEqual(['w1', 'w3', 'w2']);
    });

    it('should not move first widget up', () => {
      const { result } = renderHook(() =>
        useWidgetManagement({ defaultWidgets: ['w1', 'w2', 'w3'] })
      );

      act(() => {
        result.current.moveWidget('w1', 'up');
      });

      expect(result.current.layoutOrder).toEqual(['w1', 'w2', 'w3']);
    });

    it('should not move last widget down', () => {
      const { result } = renderHook(() =>
        useWidgetManagement({ defaultWidgets: ['w1', 'w2', 'w3'] })
      );

      act(() => {
        result.current.moveWidget('w3', 'down');
      });

      expect(result.current.layoutOrder).toEqual(['w1', 'w2', 'w3']);
    });
  });

  describe('widget status management', () => {
    it('should set widget loading state', () => {
      const { result } = renderHook(() =>
        useWidgetManagement({ defaultWidgets: ['w1'] })
      );

      act(() => {
        result.current.setWidgetLoading('w1', true);
      });

      expect(result.current.widgetStatus['w1']?.loading).toBe(true);
    });

    it('should set widget error state', () => {
      const { result } = renderHook(() =>
        useWidgetManagement({ defaultWidgets: ['w1'] })
      );

      act(() => {
        result.current.setWidgetError('w1', 'Failed to load');
      });

      expect(result.current.widgetStatus['w1']?.error).toBe('Failed to load');
      expect(result.current.widgetStatus['w1']?.loading).toBe(false);
    });

    it('should set all widgets loading', () => {
      const { result } = renderHook(() =>
        useWidgetManagement({ defaultWidgets: ['w1', 'w2', 'w3'] })
      );

      act(() => {
        result.current.setAllWidgetsLoading(true);
      });

      expect(result.current.widgetStatus['w1']?.loading).toBe(true);
      expect(result.current.widgetStatus['w2']?.loading).toBe(true);
      expect(result.current.widgetStatus['w3']?.loading).toBe(true);
    });
  });

  describe('resetWidgets', () => {
    it('should reset to default widgets', () => {
      const defaults = ['w1', 'w2'];
      const { result } = renderHook(() =>
        useWidgetManagement({ defaultWidgets: defaults })
      );

      // Add some widgets
      act(() => {
        result.current.toggleWidget('w3');
        result.current.toggleWidget('w4');
      });

      expect(result.current.addedWidgets).toHaveLength(4);

      // Reset
      act(() => {
        result.current.resetWidgets();
      });

      expect(result.current.addedWidgets).toEqual(defaults);
      expect(result.current.layoutOrder).toEqual(defaults);
    });
  });

  describe('setWidgetsFromConfig', () => {
    it('should set widgets from API config', () => {
      const { result } = renderHook(() => useWidgetManagement());

      act(() => {
        result.current.setWidgetsFromConfig(
          ['config_w1', 'config_w2'],
          ['config_w2', 'config_w1']
        );
      });

      expect(result.current.addedWidgets).toEqual(['config_w1', 'config_w2']);
      expect(result.current.layoutOrder).toEqual(['config_w2', 'config_w1']);
    });

    it('should respect maxWidgets when setting from config', () => {
      const { result } = renderHook(() =>
        useWidgetManagement({ maxWidgets: 2 })
      );

      act(() => {
        result.current.setWidgetsFromConfig(
          ['w1', 'w2', 'w3', 'w4'],
          ['w1', 'w2', 'w3', 'w4']
        );
      });

      expect(result.current.addedWidgets).toHaveLength(2);
    });
  });
});
