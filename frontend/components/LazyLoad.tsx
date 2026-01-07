/**
 * LazyLoad Component
 *
 * Defers rendering of children until they're about to enter the viewport.
 * Uses IntersectionObserver for efficient scroll-based loading.
 *
 * Benefits:
 * - Reduces initial JavaScript execution
 * - Prioritizes above-fold content
 * - Improves Time to Interactive (TTI)
 */
import React, { useState, useEffect, useRef, ReactNode } from "react";

interface LazyLoadProps {
  children: ReactNode;
  /** Height of the placeholder before content loads */
  height?: string | number;
  /** Root margin for IntersectionObserver (default: "200px" - load 200px before visible) */
  rootMargin?: string;
  /** Placeholder to show while loading (default: animated pulse) */
  placeholder?: ReactNode;
  /** Whether to skip lazy loading (useful for above-fold content) */
  immediate?: boolean;
}

export const LazyLoad: React.FC<LazyLoadProps> = ({
  children,
  height = "auto",
  rootMargin = "200px",
  placeholder,
  immediate = false,
}) => {
  const [isVisible, setIsVisible] = useState(immediate);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (immediate || isVisible) return;

    const element = ref.current;
    if (!element) return;

    // Check if IntersectionObserver is available
    if (!("IntersectionObserver" in window)) {
      setIsVisible(true);
      return;
    }

    const observer = new IntersectionObserver(
      entries => {
        if (entries[0].isIntersecting) {
          setIsVisible(true);
          observer.disconnect();
        }
      },
      {
        rootMargin,
        threshold: 0,
      }
    );

    observer.observe(element);

    return () => {
      observer.disconnect();
    };
  }, [immediate, isVisible, rootMargin]);

  if (isVisible) {
    return <>{children}</>;
  }

  const defaultPlaceholder = (
    <div
      className="animate-pulse rounded-lg bg-gray-100"
      style={{
        height: typeof height === "number" ? `${height}px` : height,
        minHeight: "80px",
      }}
    />
  );

  return (
    <div ref={ref} style={{ minHeight: typeof height === "number" ? `${height}px` : height }}>
      {placeholder ?? defaultPlaceholder}
    </div>
  );
};

export default LazyLoad;
