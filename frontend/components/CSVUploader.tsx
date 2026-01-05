import React, { useState, useCallback, ChangeEvent, DragEvent } from "react";

interface CSVUploaderProps {
  onFileProcessed: (
    headers: string[],
    sampleData: Record<string, string>[]
  ) => void;
  isLoading: boolean;
  error: string | null;
}

export const CSVUploader: React.FC<CSVUploaderProps> = ({
  onFileProcessed,
  isLoading,
  error,
}) => {
  const [dragActive, setDragActive] = useState(false);

  const handleFile = useCallback(
    async (file: File | null) => {
      if (!file) return;

      const formData = new FormData();
      formData.append("file", file);

      try {
        const response = await fetch("/api/mappings/preview", {
          method: "POST",
          body: formData,
        });

        if (!response.ok) {
          const errorData = await response.json();
          throw new Error(errorData.error || "Failed to process CSV");
        }

        const { headers, sampleData } = await response.json();
        onFileProcessed(headers, sampleData);
      } catch (err) {
        console.error("CSV upload error:", err);
        // Error handling should ideally be done in the parent component that passes 'error' prop
      }
    },
    [onFileProcessed]
  );

  const handleDrag = useCallback((e: DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === "dragenter" || e.type === "dragover") {
      setDragActive(true);
    } else if (e.type === "dragleave") {
      setDragActive(false);
    }
  }, []);

  const handleDrop = useCallback(
    (e: DragEvent) => {
      e.preventDefault();
      e.stopPropagation();
      setDragActive(false);
      if (e.dataTransfer.files && e.dataTransfer.files[0]) {
        handleFile(e.dataTransfer.files[0]);
      }
    },
    [handleFile]
  );

  const handleChange = useCallback(
    (e: ChangeEvent<HTMLInputElement>) => {
      e.preventDefault();
      if (e.target.files && e.target.files[0]) {
        handleFile(e.target.files[0]);
      }
    },
    [handleFile]
  );

  return (
    <div
      className={
        `relative rounded-lg border-2 border-dashed p-6 text-center ` +
        (dragActive ? "border-blue-500 bg-blue-50" : "border-gray-300 bg-white")
      }
      onDragEnter={handleDrag}
      onDragLeave={handleDrag}
      onDragOver={handleDrag}
      onDrop={handleDrop}
    >
      <input
        type="file"
        id="csv-upload-input"
        accept=".csv"
        onChange={handleChange}
        className="hidden"
        disabled={isLoading}
      />
      <label htmlFor="csv-upload-input" className="block cursor-pointer p-4">
        {isLoading ? (
          <p className="font-medium text-blue-600">Processing file...</p>
        ) : (
          <p className="text-gray-500">
            Drag & drop your CSV here, or{" "}
            <span className="font-medium text-blue-600">browse files</span>
          </p>
        )}
        <p className="mt-1 text-sm text-gray-400">(Max file size: 5MB)</p>
      </label>
      {error && (
        <p className="mt-2 text-sm text-red-500" role="alert">
          {error}
        </p>
      )}
    </div>
  );
};
