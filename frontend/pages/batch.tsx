import React, { useState, useCallback, useEffect } from "react";
import Head from "next/head";
import Link from "next/link";
import {
  useUser,
  useOrganization,
  UserButton,
  SignInButton,
} from "@clerk/nextjs";
import { useDropzone } from "react-dropzone";
import JSZip from "jszip";
import OrgRequiredModal from "../components/OrgRequiredModal";
import OrgSwitcher from "../components/OrgSwitcher";
import {
  isValidFile,
  isValidCSVFile,
  isFileSizeValid,
} from "../lib/type-guards";
import type { ClientReportV2 } from "../lib/report-dto";

interface BatchFile {
  id: string;
  file: File;
  status: "pending" | "processing" | "completed" | "error";
  progress: number;
  report?: ClientReportV2;
  error?: string;
  pdfUrl?: string;
  xlsxUrl?: string;
}

export default function BatchPage() {
  const { isSignedIn, isLoaded: userLoaded } = useUser();
  const { organization, isLoaded: orgLoaded } = useOrganization();
  const [showOrgModal, setShowOrgModal] = useState(false);
  const [files, setFiles] = useState<BatchFile[]>([]);
  const [isProcessing, setIsProcessing] = useState(false);
  const [analystNotes, setAnalystNotes] = useState("");

  // All hooks must be called unconditionally (before any early returns)
  const onDrop = useCallback((acceptedFiles: File[]) => {
    const newFiles = acceptedFiles
      .filter(
        file =>
          isValidFile(file) && isValidCSVFile(file) && isFileSizeValid(file)
      )
      .map(file => ({
        id: Math.random().toString(36).substr(2, 9),
        file,
        status: "pending" as const,
        progress: 0,
      }));
    setFiles(prev => [...prev, ...newFiles]);
  }, []);

  // Show org modal if signed in but no org selected
  useEffect(() => {
    if (userLoaded && orgLoaded && isSignedIn && !organization) {
      setShowOrgModal(true);
    }
  }, [userLoaded, orgLoaded, isSignedIn, organization]);

  const processFile = async (batchFile: BatchFile) => {
    // Update status to processing
    setFiles(prev =>
      prev.map(f =>
        f.id === batchFile.id ? { ...f, status: "processing", progress: 10 } : f
      )
    );

    const formData = new FormData();
    formData.append("file", batchFile.file);
    formData.append("client_name", organization?.name || "Organization");
    if (analystNotes) formData.append("analyst_notes", analystNotes);
    formData.append("enable_forecasting", "true"); // Default to enabled for batch
    formData.append("industry", "b2b_saas"); // Default, could be made configurable per file

    try {
      // Simulate progress
      const interval = setInterval(() => {
        setFiles(prev =>
          prev.map(f => {
            if (f.id !== batchFile.id) return f;
            return { ...f, progress: Math.min(f.progress + 5, 90) };
          })
        );
      }, 500);

      const res = await fetch("/api/generate-report", {
        method: "POST",
        body: formData,
      });

      clearInterval(interval);

      if (!res.ok) {
        throw new Error(`Server error: ${res.status}`);
      }

      const text = await res.text();
      let data: { report?: ClientReportV2 } | null = null;
      try {
        data = JSON.parse(text) as { report?: ClientReportV2 };
      } catch {
        data = null;
      }

      if (!data || !data.report) {
        throw new Error("Invalid response format");
      }

      // Generate PDF buffer (client-side usually, but we need blob for zip)
      // Since we don't have client-side PDF generation logic exposed as a pure function easily importable here without dynamic loading issues,
      // we will fetch the PDF from the API we just built (or similar).
      // Actually, standard pattern is to use the API for download.
      // For the ZIP, we'll fetch the blobs.

      setFiles(prev =>
        prev.map(f => {
          if (f.id !== batchFile.id) return f;
          return {
            ...f,
            status: "completed",
            progress: 100,
            report: data.report,
          };
        })
      );
    } catch (error) {
      console.error(error);
      setFiles(prev =>
        prev.map(f => {
          if (f.id !== batchFile.id) return f;
          return {
            ...f,
            status: "error",
            progress: 0,
            error: error instanceof Error ? error.message : "Unknown error",
          };
        })
      );
    }
  };

  const startBatch = async () => {
    setIsProcessing(true);
    // Process sequentially to avoid rate limits
    for (const file of files) {
      if (file.status === "pending") {
        await processFile(file);
      }
    }
    setIsProcessing(false);
  };

  const downloadAllZip = async () => {
    const zip = new JSZip();
    const completed = files.filter(f => f.status === "completed" && f.report);

    if (completed.length === 0) return;

    // We need to fetch the actual files (XLSX/PDF) for the zip.
    // We can call our generation APIs.

    await Promise.all(
      completed.map(async f => {
        if (!f.report) return;
        const slug = f.report.client_slug || "report";

        // Fetch XLSX
        try {
          const res = await fetch("/api/generate-report-xlsx", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ report: f.report }),
          });
          if (res.ok) {
            const blob = await res.blob();
            zip.file(`${slug}.xlsx`, blob);
          }
        } catch (e) {
          console.error(e);
        }

        // Fetch PDF (optional, adds time)
        // ...
      })
    );

    const content = await zip.generateAsync({ type: "blob" });
    const url = URL.createObjectURL(content);
    const link = document.createElement("a");
    link.href = url;
    link.download = `funnellift_batch_${new Date().toISOString().split("T")[0]}.zip`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept: { "text/csv": [".csv"] },
    multiple: true,
    maxSize: 10 * 1024 * 1024,
  });

  // Show loading state while Clerk loads
  if (!userLoaded || !orgLoaded) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gray-50">
        <div className="text-center">
          <div className="mx-auto mb-4 h-8 w-8 animate-spin rounded-full border-4 border-indigo-600 border-t-transparent"></div>
          <p className="text-gray-600">Loading...</p>
        </div>
      </div>
    );
  }

  // Show sign-in prompt if not authenticated
  if (!isSignedIn) {
    return (
      <>
        <Head>
          <title>Sign In Required | FunnelLIFT</title>
        </Head>
        <div className="flex min-h-screen flex-col items-center justify-center bg-gradient-to-b from-gray-50 to-gray-100 px-4">
          <div className="text-center">
            <h1 className="mb-4 text-3xl font-bold text-gray-900">
              Sign In Required
            </h1>
            <p className="mb-6 text-gray-600">
              Please sign in to access Batch Processing.
            </p>
            <SignInButton mode="modal">
              <button className="rounded-lg bg-indigo-600 px-6 py-3 font-semibold text-white hover:bg-indigo-700">
                Sign In to Continue
              </button>
            </SignInButton>
          </div>
        </div>
      </>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <Head>
        <title>Batch Processing - FunnelLIFT AI</title>
      </Head>

      <header className="bg-white shadow-sm">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-6 py-4">
          <div className="flex items-center space-x-4">
            <Link
              href="/"
              className="text-xl font-bold text-indigo-600 hover:text-indigo-700"
            >
              FunnelLIFT AI
            </Link>
            <span className="text-gray-300">/</span>
            <span className="font-medium text-gray-900">Batch Processing</span>
          </div>
          <div className="flex items-center space-x-4">
            <OrgSwitcher />
            <UserButton afterSignOutUrl="/">
              <UserButton.MenuItems>
                <UserButton.Link
                  label="Onboarding Settings"
                  labelIcon={<span>🚀</span>}
                  href="/onboarding"
                />
              </UserButton.MenuItems>
            </UserButton>
          </div>
        </div>
      </header>

      <OrgRequiredModal
        isOpen={showOrgModal}
        onOrgCreated={() => setShowOrgModal(false)}
      />

      <main className="mx-auto max-w-7xl p-6">
        <div className="mb-8">
          <h1 className="text-2xl font-bold text-gray-900">
            Batch Report Generation
          </h1>
          <p className="mt-1 text-gray-600">
            Upload multiple CSV files to generate reports for multiple clients
            simultaneously.
          </p>
        </div>

        <div className="grid gap-8 lg:grid-cols-3">
          {/* Sidebar / Configuration */}
          <div className="space-y-6">
            <div className="rounded-lg bg-white p-6 shadow-sm">
              <h2 className="mb-4 text-lg font-medium text-gray-900">
                Configuration
              </h2>

              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700">
                    Analyst Notes
                  </label>
                  <textarea
                    value={analystNotes}
                    onChange={e => setAnalystNotes(e.target.value)}
                    className="mt-1 block w-full rounded-md border-gray-300 shadow-sm focus:border-indigo-500 focus:ring-indigo-500 sm:text-sm"
                    rows={4}
                    placeholder="Notes to include in all reports..."
                  />
                </div>

                <div className="rounded-md bg-blue-50 p-4">
                  <div className="flex">
                    <div className="flex-shrink-0">
                      <span className="text-blue-400">ℹ️</span>
                    </div>
                    <div className="ml-3">
                      <h3 className="text-sm font-medium text-blue-800">
                        Default Settings
                      </h3>
                      <div className="mt-2 text-sm text-blue-700">
                        <p>All reports will be generated with:</p>
                        <ul className="mt-1 list-disc space-y-1 pl-5">
                          <li>Forecasting: Enabled</li>
                          <li>Industry: B2B SaaS</li>
                          <li>Rank by: Spend</li>
                        </ul>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Main Area */}
          <div className="space-y-6 lg:col-span-2">
            {/* Dropzone */}
            <div
              {...getRootProps()}
              className={`relative cursor-pointer rounded-lg border-2 border-dashed p-12 text-center transition-colors ${
                isDragActive
                  ? "border-indigo-500 bg-indigo-50"
                  : "border-gray-300 bg-white hover:border-gray-400"
              }`}
            >
              <input {...getInputProps()} />
              <div className="space-y-2">
                <span className="text-4xl">📄</span>
                <p className="text-lg font-medium text-gray-900">
                  Drop CSV files here
                </p>
                <p className="text-gray-500">
                  or click to select multiple files
                </p>
              </div>
            </div>

            {/* File List */}
            {files.length > 0 && (
              <div className="overflow-hidden rounded-lg bg-white shadow-sm">
                <div className="flex items-center justify-between border-b border-gray-200 bg-gray-50 px-6 py-4">
                  <h3 className="font-medium text-gray-900">
                    Files ({files.length})
                  </h3>
                  <div className="space-x-3">
                    <button
                      onClick={() => setFiles([])}
                      disabled={isProcessing}
                      className="text-sm text-gray-600 hover:text-gray-900 disabled:opacity-50"
                    >
                      Clear All
                    </button>
                    {files.some(f => f.status === "completed") && (
                      <button
                        onClick={downloadAllZip}
                        className="text-sm font-medium text-indigo-600 hover:text-indigo-700"
                      >
                        Download All (ZIP)
                      </button>
                    )}
                  </div>
                </div>
                <ul className="divide-y divide-gray-200">
                  {files.map(file => (
                    <li key={file.id} className="p-4">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center space-x-3">
                          <span className="text-2xl">
                            {file.status === "completed"
                              ? "✅"
                              : file.status === "error"
                                ? "❌"
                                : "📄"}
                          </span>
                          <div>
                            <p className="font-medium text-gray-900">
                              {file.file.name}
                            </p>
                            <p className="text-xs text-gray-500">
                              {(file.file.size / 1024).toFixed(1)} KB
                            </p>
                          </div>
                        </div>
                        <div className="flex items-center space-x-4">
                          {file.status === "processing" && (
                            <div className="w-24">
                              <div className="h-2 w-full overflow-hidden rounded-full bg-gray-200">
                                <div
                                  className="h-2 rounded-full bg-indigo-600 transition-all duration-300"
                                  style={{ width: `${file.progress}%` }}
                                ></div>
                              </div>
                            </div>
                          )}
                          {file.status === "error" && (
                            <span className="text-sm text-red-600">
                              {file.error}
                            </span>
                          )}
                          {file.status === "completed" && file.report && (
                            <div className="flex space-x-2">
                              {/* Use simple download links hitting our API */}
                              <button
                                onClick={async () => {
                                  const res = await fetch(
                                    "/api/generate-report-xlsx",
                                    {
                                      method: "POST",
                                      headers: {
                                        "Content-Type": "application/json",
                                      },
                                      body: JSON.stringify({
                                        report: file.report,
                                      }),
                                    }
                                  );
                                  const blob = await res.blob();
                                  const url = URL.createObjectURL(blob);
                                  const a = document.createElement("a");
                                  a.href = url;
                                  a.download = `${file.report?.client_slug || "report"}.xlsx`;
                                  a.click();
                                }}
                                className="text-xs text-blue-600 hover:underline"
                              >
                                XLSX
                              </button>
                              <button
                                onClick={async () => {
                                  const res = await fetch(
                                    "/api/generate-report-pptx",
                                    {
                                      method: "POST",
                                      headers: {
                                        "Content-Type": "application/json",
                                      },
                                      body: JSON.stringify({
                                        report: file.report,
                                      }),
                                    }
                                  );
                                  const blob = await res.blob();
                                  const url = URL.createObjectURL(blob);
                                  const a = document.createElement("a");
                                  a.href = url;
                                  a.download = `${file.report?.client_slug || "report"}.pptx`;
                                  a.click();
                                }}
                                className="text-xs text-orange-600 hover:underline"
                              >
                                PPTX
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    </li>
                  ))}
                </ul>
                <div className="bg-gray-50 px-6 py-4">
                  <button
                    onClick={startBatch}
                    disabled={
                      isProcessing || files.every(f => f.status === "completed")
                    }
                    className="w-full rounded-md bg-indigo-600 py-2 text-sm font-medium text-white shadow-sm hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {isProcessing ? "Processing..." : "Generate Reports"}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
