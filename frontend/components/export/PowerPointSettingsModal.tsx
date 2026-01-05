import React, { useState, useEffect, useCallback } from "react";
import {
  type SlideConfig,
  type PptxExportConfig,
  DEFAULT_SLIDE_CONFIG,
  PRESET_TEMPLATES,
} from "@/lib/pptx-types";

const STORAGE_KEY = "pptx-slide-config";

interface PowerPointSettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  onExport: (config: PptxExportConfig) => void;
  isExporting?: boolean;
}

export default function PowerPointSettingsModal({
  isOpen,
  onClose,
  onExport,
  isExporting = false,
}: PowerPointSettingsModalProps) {
  const [slides, setSlides] = useState<SlideConfig[]>(() => {
    // Load from localStorage on mount
    if (typeof window !== "undefined") {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        try {
          return JSON.parse(saved);
        } catch {
          return [...DEFAULT_SLIDE_CONFIG];
        }
      }
    }
    return [...DEFAULT_SLIDE_CONFIG];
  });

  const [draggedIndex, setDraggedIndex] = useState<number | null>(null);
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);

  // Persist to localStorage when slides change
  useEffect(() => {
    if (typeof window !== "undefined") {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(slides));
    }
  }, [slides]);

  // Apply preset template
  const applyPreset = (presetKey: keyof typeof PRESET_TEMPLATES) => {
    const preset = PRESET_TEMPLATES[presetKey];
    setSlides([...preset.slides]);
  };

  // Toggle slide enabled state
  const toggleSlide = (type: string) => {
    // Don't allow disabling title or closing
    if (type === "title" || type === "closing") return;

    setSlides(prev =>
      prev.map(s => (s.type === type ? { ...s, enabled: !s.enabled } : s))
    );
  };

  // Get sorted slides for display (title first, closing last, others by order)
  const getSortedSlides = useCallback(() => {
    const titleSlide = slides.find(s => s.type === "title");
    const closingSlide = slides.find(s => s.type === "closing");
    const middleSlides = slides
      .filter(s => s.type !== "title" && s.type !== "closing")
      .sort((a, b) => a.order - b.order);

    return [
      ...(titleSlide ? [titleSlide] : []),
      ...middleSlides,
      ...(closingSlide ? [closingSlide] : []),
    ];
  }, [slides]);

  // Handle drag start
  const handleDragStart = (
    e: React.DragEvent,
    index: number,
    slide: SlideConfig
  ) => {
    // Don't allow dragging title (index 0) or closing (last) or disabled slides
    if (slide.type === "title" || slide.type === "closing" || !slide.enabled) {
      e.preventDefault();
      return;
    }
    setDraggedIndex(index);
    e.dataTransfer.effectAllowed = "move";
    e.dataTransfer.setData("text/plain", String(index));
  };

  // Handle drag over
  const handleDragOver = (
    e: React.DragEvent,
    index: number,
    slide: SlideConfig
  ) => {
    e.preventDefault();
    // Don't allow dropping on title, closing, or disabled slides
    if (slide.type === "title" || slide.type === "closing" || !slide.enabled) {
      e.dataTransfer.dropEffect = "none";
      return;
    }
    e.dataTransfer.dropEffect = "move";
    setDragOverIndex(index);
  };

  // Handle drop
  const handleDrop = (e: React.DragEvent, targetIndex: number) => {
    e.preventDefault();
    if (draggedIndex === null || draggedIndex === targetIndex) {
      setDraggedIndex(null);
      setDragOverIndex(null);
      return;
    }

    const sortedSlides = getSortedSlides();
    const targetSlide = sortedSlides[targetIndex];

    // Don't allow dropping on title or closing
    if (targetSlide.type === "title" || targetSlide.type === "closing") {
      setDraggedIndex(null);
      setDragOverIndex(null);
      return;
    }

    // Reorder the middle slides (exclude title at 0 and closing at end)
    const middleSlides = sortedSlides.filter(
      s => s.type !== "title" && s.type !== "closing"
    );

    // Adjust indices for middle array (subtract 1 for title)
    const fromIdx = draggedIndex - 1;
    const toIdx = targetIndex - 1;

    if (
      fromIdx < 0 ||
      toIdx < 0 ||
      fromIdx >= middleSlides.length ||
      toIdx >= middleSlides.length
    ) {
      setDraggedIndex(null);
      setDragOverIndex(null);
      return;
    }

    // Reorder
    const [movedItem] = middleSlides.splice(fromIdx, 1);
    middleSlides.splice(toIdx, 0, movedItem);

    // Update order values
    const reorderedMiddle = middleSlides.map((s, i) => ({
      ...s,
      order: i + 1,
    }));

    // Reconstruct full slides array with updated orders
    setSlides(prev => {
      const title = prev.find(s => s.type === "title")!;
      const closing = prev.find(s => s.type === "closing")!;
      return [
        { ...title, order: 0 },
        ...reorderedMiddle,
        { ...closing, order: 99 },
      ];
    });

    setDraggedIndex(null);
    setDragOverIndex(null);
  };

  // Handle export
  const handleExport = () => {
    onExport({ slides });
  };

  // Count enabled slides
  const enabledCount = slides.filter(s => s.enabled).length;

  if (!isOpen) return null;

  const sortedSlides = getSortedSlides();

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black bg-opacity-50">
      <div className="max-h-[90vh] w-full max-w-lg overflow-auto rounded-lg bg-white p-6 shadow-xl">
        <h2 className="mb-4 text-xl font-bold text-gray-900">
          Customize PowerPoint Export
        </h2>

        {/* Preset Templates */}
        <div className="mb-6">
          <label className="mb-2 block text-sm font-medium text-gray-700">
            Quick Templates
          </label>
          <div className="flex flex-wrap gap-2">
            {Object.entries(PRESET_TEMPLATES).map(([key, template]) => (
              <button
                key={key}
                onClick={() =>
                  applyPreset(key as keyof typeof PRESET_TEMPLATES)
                }
                className="rounded-md border border-gray-300 bg-white px-3 py-1.5 text-sm font-medium text-gray-700 transition-colors hover:bg-gray-50"
              >
                {template.label}
              </button>
            ))}
          </div>
        </div>

        {/* Slide List */}
        <div className="mb-6">
          <label className="mb-2 block text-sm font-medium text-gray-700">
            Slides to Include{" "}
            <span className="text-gray-400">(drag to reorder)</span>
          </label>
          <div className="divide-y divide-gray-100 rounded-lg border border-gray-200">
            {sortedSlides.map((slide, index) => {
              const isLocked =
                slide.type === "title" || slide.type === "closing";
              const isDragging = draggedIndex === index;
              const isDragOver =
                dragOverIndex === index && draggedIndex !== index;

              return (
                <div
                  key={slide.type}
                  draggable={!isLocked && slide.enabled}
                  onDragStart={e => handleDragStart(e, index, slide)}
                  onDragOver={e => handleDragOver(e, index, slide)}
                  onDragLeave={() => setDragOverIndex(null)}
                  onDrop={e => handleDrop(e, index)}
                  onDragEnd={() => {
                    setDraggedIndex(null);
                    setDragOverIndex(null);
                  }}
                  className={`flex items-center gap-3 px-3 py-2.5 transition-colors ${isLocked ? "cursor-not-allowed bg-gray-50" : ""} ${!slide.enabled && !isLocked ? "opacity-50" : ""} ${isDragging ? "bg-blue-50 opacity-50" : ""} ${isDragOver ? "border-t-2 border-blue-400 bg-blue-100" : ""} ${!isLocked && slide.enabled ? "cursor-grab hover:bg-gray-50 active:cursor-grabbing" : ""} `}
                >
                  {/* Drag Handle */}
                  <span
                    className={`text-gray-400 ${isLocked || !slide.enabled ? "invisible" : ""}`}
                  >
                    ≡
                  </span>

                  {/* Checkbox */}
                  <input
                    type="checkbox"
                    checked={slide.enabled}
                    onChange={() => toggleSlide(slide.type)}
                    disabled={isLocked}
                    className="rounded border-gray-300 text-orange-600 focus:ring-orange-500 disabled:opacity-50"
                  />

                  {/* Label */}
                  <span
                    className={`flex-grow text-sm ${isLocked ? "text-gray-500" : "text-gray-700"}`}
                  >
                    {slide.label}
                    {isLocked && (
                      <span className="ml-2 text-xs text-gray-400">
                        (
                        {slide.type === "title"
                          ? "always first"
                          : "always last"}
                        )
                      </span>
                    )}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Slide Count Preview */}
        <p className="mb-6 text-sm text-gray-500">
          {enabledCount} slide{enabledCount !== 1 ? "s" : ""} will be generated
        </p>

        {/* Actions */}
        <div className="flex justify-end gap-3">
          <button
            onClick={onClose}
            disabled={isExporting}
            className="rounded-md border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            onClick={handleExport}
            disabled={isExporting || enabledCount === 0}
            className="rounded-md bg-orange-600 px-4 py-2 text-sm font-medium text-white hover:bg-orange-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isExporting ? "Generating..." : "Generate PowerPoint"}
          </button>
        </div>
      </div>
    </div>
  );
}
