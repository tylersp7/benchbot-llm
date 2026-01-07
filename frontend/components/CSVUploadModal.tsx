/**
 * CSV Upload Modal
 *
 * A modal dialog for uploading CSV files with drag-and-drop support.
 * Uses the /api/uploads/csv endpoint which stages data to PostgreSQL
 * and merges it via the merge_upload() stored procedure.
 */

import { useState, useCallback, useRef, useEffect } from "react";
import { useIsMobile } from "../hooks/useMediaQuery";

interface CSVUploadModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess?: (uploadId: string, rowsStaged: number) => void;
}

type UploadState = "idle" | "uploading" | "success" | "error";

export default function CSVUploadModal({
  isOpen,
  onClose,
  onSuccess,
}: CSVUploadModalProps) {
  const isMobile = useIsMobile();
  const [uploadState, setUploadState] = useState<UploadState>("idle");
  const [dragActive, setDragActive] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [uploadResult, setUploadResult] = useState<{
    uploadId: string;
    rowsStaged: number;
  } | null>(null);
  const [uploadProgress, setUploadProgress] = useState(0);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const resetState = useCallback(() => {
    setUploadState("idle");
    setDragActive(false);
    setErrorMessage(null);
    setUploadResult(null);
    setUploadProgress(0);
  }, []);

  const handleClose = useCallback(() => {
    resetState();
    onClose();
  }, [resetState, onClose]);

  const uploadFile = useCallback(
    async (file: File) => {
      if (!file.name.endsWith(".csv")) {
        setErrorMessage("Please upload a CSV file");
        setUploadState("error");
        return;
      }

      setUploadState("uploading");
      setErrorMessage(null);
      setUploadProgress(0);

      const formData = new FormData();
      formData.append("file", file);

      try {
        // Use XMLHttpRequest for progress tracking
        const xhr = new XMLHttpRequest();

        const uploadPromise = new Promise<{
          ok: boolean;
          uploadId?: string;
          rowsStaged?: number;
          error?: string;
        }>((resolve, reject) => {
          xhr.upload.addEventListener("progress", event => {
            if (event.lengthComputable) {
              const percent = Math.round((event.loaded / event.total) * 100);
              setUploadProgress(percent);
            }
          });

          xhr.addEventListener("load", () => {
            try {
              const response = JSON.parse(xhr.responseText);
              resolve(response);
            } catch {
              reject(new Error("Invalid response from server"));
            }
          });

          xhr.addEventListener("error", () => {
            reject(new Error("Upload failed"));
          });

          xhr.open("POST", "/api/uploads/csv");
          xhr.send(formData);
        });

        const result = await uploadPromise;

        if (result.ok && result.uploadId) {
          setUploadResult({
            uploadId: result.uploadId,
            rowsStaged: result.rowsStaged || 0,
          });
          setUploadState("success");
          onSuccess?.(result.uploadId, result.rowsStaged || 0);
        } else {
          setErrorMessage(result.error || "Upload failed");
          setUploadState("error");
        }
      } catch (err) {
        setErrorMessage(
          err instanceof Error ? err.message : "An error occurred"
        );
        setUploadState("error");
      }
    },
    [onSuccess]
  );

  const handleDrag = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === "dragenter" || e.type === "dragover") {
      setDragActive(true);
    } else if (e.type === "dragleave") {
      setDragActive(false);
    }
  }, []);

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      e.stopPropagation();
      setDragActive(false);

      const file = e.dataTransfer.files?.[0];
      if (file) {
        uploadFile(file);
      }
    },
    [uploadFile]
  );

  const handleFileInput = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (file) {
        uploadFile(file);
      }
    },
    [uploadFile]
  );

  const handleBrowseClick = useCallback(() => {
    fileInputRef.current?.click();
  }, []);

  // Handle escape key to close modal
  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        handleClose();
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, handleClose]);

  if (!isOpen) return null;

  return (
    <div
      className={`fixed inset-0 z-50 ${isMobile ? "" : "flex items-center justify-center"}`}
    >
      {/* Backdrop */}
      <div
        className="absolute inset-0 bg-black/60 backdrop-blur-sm"
        onClick={handleClose}
      />

      {/* Modal */}
      <div
        className={`relative z-10 bg-white shadow-2xl ${
          isMobile
            ? "animate-slide-up flex h-full w-full flex-col"
            : "mx-4 w-full max-w-md rounded-xl"
        }`}
      >
        {/* Header */}
        <div
          className={`flex items-center justify-between border-b border-gray-200 ${isMobile ? "px-4 py-3" : "px-6 py-4"}`}
        >
          <div className="flex items-center gap-3">
            <span className={isMobile ? "text-xl" : "text-2xl"}>📊</span>
            <div>
              <h2
                className={`font-semibold text-gray-900 ${isMobile ? "text-base" : "text-lg"}`}
              >
                Upload CSV Data
              </h2>
              <p className="text-sm text-gray-500">
                Import your marketing metrics
              </p>
            </div>
          </div>
          <button
            onClick={handleClose}
            className={`rounded-lg text-gray-400 transition-colors hover:bg-gray-100 hover:text-gray-600 ${isMobile ? "-mr-2 flex min-h-touch min-w-touch items-center justify-center p-2" : "p-2"}`}
            aria-label="Close"
          >
            <svg
              className="h-5 w-5"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M6 18L18 6M6 6l12 12"
              />
            </svg>
          </button>
        </div>

        {/* Content */}
        <div className={`${isMobile ? "flex-1 overflow-y-auto p-4" : "p-6"}`}>
          {uploadState === "idle" && (
            <>
              {/* Drop zone */}
              <div
                onDragEnter={handleDrag}
                onDragOver={handleDrag}
                onDragLeave={handleDrag}
                onDrop={handleDrop}
                className={`relative cursor-pointer rounded-lg border-2 border-dashed p-8 text-center transition-colors ${
                  dragActive
                    ? "border-blue-500 bg-blue-50"
                    : "border-gray-300 hover:border-gray-400 hover:bg-gray-50"
                } `}
                onClick={handleBrowseClick}
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".csv"
                  onChange={handleFileInput}
                  className="hidden"
                />

                <div className="flex flex-col items-center gap-3">
                  <div
                    className={`flex h-12 w-12 items-center justify-center rounded-full ${dragActive ? "bg-blue-100" : "bg-gray-100"} `}
                  >
                    <svg
                      className={`h-6 w-6 ${dragActive ? "text-blue-500" : "text-gray-400"}`}
                      fill="none"
                      viewBox="0 0 24 24"
                      stroke="currentColor"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={2}
                        d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12"
                      />
                    </svg>
                  </div>

                  <div>
                    <p className="text-sm font-medium text-gray-700">
                      {dragActive
                        ? "Drop your file here"
                        : "Drag and drop your CSV file"}
                    </p>
                    <p className="mt-1 text-xs text-gray-500">
                      or{" "}
                      <span className="text-blue-600 hover:text-blue-700">
                        browse
                      </span>{" "}
                      to select
                    </p>
                  </div>
                </div>
              </div>

              {/* Format hint */}
              <p className="mt-4 text-center text-xs text-gray-500">
                Supports CSV files with columns: date, platform, spend,
                impressions, clicks, conversions, revenue
              </p>
            </>
          )}

          {uploadState === "uploading" && (
            <div className="py-8 text-center">
              <div className="relative mx-auto mb-4 h-16 w-16">
                <svg
                  className="h-16 w-16 animate-spin text-blue-500"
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
              </div>
              <p className="text-sm font-medium text-gray-700">
                Uploading... {uploadProgress}%
              </p>
              <div className="mt-3 h-2 w-full rounded-full bg-gray-200">
                <div
                  className="h-2 rounded-full bg-blue-500 transition-all duration-300"
                  style={{ width: `${uploadProgress}%` }}
                />
              </div>
            </div>
          )}

          {uploadState === "success" && (
            <div className="py-8 text-center">
              <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-green-100">
                <svg
                  className="h-8 w-8 text-green-500"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M5 13l4 4L19 7"
                  />
                </svg>
              </div>
              <p className="text-lg font-medium text-gray-900">
                Upload Complete!
              </p>
              <p className="mt-1 text-sm text-gray-500">
                {uploadResult?.rowsStaged.toLocaleString()} rows imported
                successfully
              </p>
              <button
                onClick={handleClose}
                className="mt-6 rounded-lg bg-blue-600 px-6 py-2 text-sm font-medium text-white transition-colors hover:bg-blue-700"
              >
                Done
              </button>
            </div>
          )}

          {uploadState === "error" && (
            <div className="py-8 text-center">
              <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-red-100">
                <svg
                  className="h-8 w-8 text-red-500"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M6 18L18 6M6 6l12 12"
                  />
                </svg>
              </div>
              <p className="text-lg font-medium text-gray-900">Upload Failed</p>
              <p className="mt-1 text-sm text-red-600">{errorMessage}</p>
              <button
                onClick={resetState}
                className="mt-6 rounded-lg bg-gray-600 px-6 py-2 text-sm font-medium text-white transition-colors hover:bg-gray-700"
              >
                Try Again
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
