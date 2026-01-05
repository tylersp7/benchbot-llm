import { useState, useEffect, useCallback, useRef } from "react";

export type WidgetState = { loading: boolean; error?: string | null };

export interface WidgetManagementOptions {
  storageKey?: string;
  orderStorageKey?: string;
  maxWidgets?: number;
  defaultWidgets?: string[];
  persistToApi?: boolean;
}

const DEFAULT_OPTIONS: Required<WidgetManagementOptions> = {
  storageKey: "benchbot.simplified.widgets",
  orderStorageKey: "benchbot.simplified.layout",
  maxWidgets: 6,
  defaultWidgets: [
    "ad_performance_overview",
    "simplified_forecast",
    "simplified_recommendations",
  ],
  persistToApi: false,
};

export interface WidgetManagementState {
  addedWidgets: string[];
  layoutOrder: string[];
  widgetStatus: Record<string, WidgetState>;
  isSyncing: boolean;
}

export interface WidgetManagementActions {
  toggleWidget: (widgetId: string) => void;
  moveWidget: (widgetId: string, direction: "up" | "down") => void;
  setWidgetLoading: (widgetId: string, loading: boolean) => void;
  setWidgetError: (widgetId: string, error: string | null) => void;
  setAllWidgetsLoading: (loading: boolean) => void;
  resetWidgets: () => void;
  setWidgetsFromConfig: (selection: string[], order: string[]) => void;
}

export function useWidgetManagement(
  options: WidgetManagementOptions = {}
): WidgetManagementState & WidgetManagementActions {
  const opts = { ...DEFAULT_OPTIONS, ...options };
  const {
    storageKey,
    orderStorageKey,
    maxWidgets,
    defaultWidgets,
    persistToApi,
  } = opts;

  const [addedWidgets, setAddedWidgets] = useState<string[]>(defaultWidgets);
  const [layoutOrder, setLayoutOrder] = useState<string[]>(defaultWidgets);
  const [widgetStatus, setWidgetStatus] = useState<Record<string, WidgetState>>(
    {}
  );
  const [isSyncing, setIsSyncing] = useState(false);
  const persistTimer = useRef<NodeJS.Timeout | null>(null);

  // Hydrate from localStorage on mount
  useEffect(() => {
    try {
      if (typeof window === "undefined") return;

      const stored = window.localStorage.getItem(storageKey);
      if (stored) {
        const parsed = JSON.parse(stored);
        if (Array.isArray(parsed) && parsed.every(w => typeof w === "string")) {
          setAddedWidgets(parsed.slice(0, maxWidgets));
          setLayoutOrder(parsed.slice(0, maxWidgets));
        }
      }

      const storedOrder = window.localStorage.getItem(orderStorageKey);
      if (storedOrder) {
        const parsedOrder = JSON.parse(storedOrder);
        if (
          Array.isArray(parsedOrder) &&
          parsedOrder.every(w => typeof w === "string")
        ) {
          setLayoutOrder(parsedOrder.slice(0, maxWidgets));
        }
      }
    } catch {
      // Ignore storage errors
    }
  }, [storageKey, orderStorageKey, maxWidgets]);

  // Persist to localStorage when widgets change
  useEffect(() => {
    try {
      if (typeof window !== "undefined") {
        window.localStorage.setItem(storageKey, JSON.stringify(addedWidgets));
        window.localStorage.setItem(
          orderStorageKey,
          JSON.stringify(layoutOrder)
        );
      }
    } catch {
      // Ignore storage errors
    }

    // Optionally persist to API with debounce
    if (persistToApi) {
      if (persistTimer.current) {
        clearTimeout(persistTimer.current);
      }
      persistTimer.current = setTimeout(() => {
        setIsSyncing(true);
        // API call would go here
        fetch("/api/dashboard/config/save", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ selection: addedWidgets, order: layoutOrder }),
        }).finally(() => setIsSyncing(false));
      }, 1000);
    }
  }, [addedWidgets, layoutOrder, storageKey, orderStorageKey, persistToApi]);

  // Initialize widget status for added widgets
  useEffect(() => {
    setWidgetStatus(prev => {
      const next: Record<string, WidgetState> = { ...prev };
      addedWidgets.forEach(id => {
        if (!next[id]) {
          next[id] = { loading: false, error: null };
        }
      });
      return next;
    });
  }, [addedWidgets]);

  const toggleWidget = useCallback(
    (widgetId: string) => {
      setAddedWidgets(prev => {
        if (prev.includes(widgetId)) {
          const next = prev.filter(w => w !== widgetId);
          setLayoutOrder(order => order.filter(id => id !== widgetId));
          return next;
        }
        if (prev.length >= maxWidgets) return prev;
        setLayoutOrder(order => [
          ...order.filter(id => id !== widgetId),
          widgetId,
        ]);
        return [...prev, widgetId];
      });
    },
    [maxWidgets]
  );

  const moveWidget = useCallback(
    (widgetId: string, direction: "up" | "down") => {
      setLayoutOrder(prev => {
        const idx = prev.indexOf(widgetId);
        if (idx === -1) return prev;
        const swapWith = direction === "up" ? idx - 1 : idx + 1;
        if (swapWith < 0 || swapWith >= prev.length) return prev;
        const next = [...prev];
        [next[idx], next[swapWith]] = [next[swapWith], next[idx]];
        return next;
      });
    },
    []
  );

  const setWidgetLoading = useCallback((widgetId: string, loading: boolean) => {
    setWidgetStatus(prev => ({
      ...prev,
      [widgetId]: {
        ...prev[widgetId],
        loading,
        error: loading ? null : prev[widgetId]?.error,
      },
    }));
  }, []);

  const setWidgetError = useCallback(
    (widgetId: string, error: string | null) => {
      setWidgetStatus(prev => ({
        ...prev,
        [widgetId]: { ...prev[widgetId], loading: false, error },
      }));
    },
    []
  );

  const setAllWidgetsLoading = useCallback(
    (loading: boolean) => {
      setWidgetStatus(prev => {
        const next = { ...prev };
        layoutOrder.forEach(id => {
          next[id] = { loading, error: loading ? null : prev[id]?.error };
        });
        return next;
      });
    },
    [layoutOrder]
  );

  const resetWidgets = useCallback(() => {
    setAddedWidgets(defaultWidgets);
    setLayoutOrder(defaultWidgets);
  }, [defaultWidgets]);

  const setWidgetsFromConfig = useCallback(
    (selection: string[], order: string[]) => {
      if (Array.isArray(selection)) {
        setAddedWidgets(selection.slice(0, maxWidgets));
      }
      if (Array.isArray(order)) {
        setLayoutOrder(order.slice(0, maxWidgets));
      }
    },
    [maxWidgets]
  );

  return {
    // State
    addedWidgets,
    layoutOrder,
    widgetStatus,
    isSyncing,
    // Actions
    toggleWidget,
    moveWidget,
    setWidgetLoading,
    setWidgetError,
    setAllWidgetsLoading,
    resetWidgets,
    setWidgetsFromConfig,
  };
}
