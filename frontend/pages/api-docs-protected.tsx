/**
 * Password-Protected API Documentation Page
 *
 * SECURITY FIX (2025-10-15):
 * - Password verification now happens server-side via API route
 * - Uses secure HTTP-only cookies for session management
 * - No password exposure to client code
 *
 * PREVIOUS VULNERABILITY:
 * - Used NEXT_PUBLIC_ env var (exposed to all clients)
 * - Password was visible in JavaScript bundle
 * - Complete bypass possible by inspecting code
 */

import React, { useState, useEffect, useRef, useCallback } from "react";
import Script from "next/script";

const ApiDocsProtected = () => {
  const [password, setPassword] = useState("");
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");
  const swaggerReady = useRef(false);

  // Check if already authenticated via cookie on mount
  useEffect(() => {
    checkAuthStatus();
  }, []);

  const checkAuthStatus = async () => {
    try {
      // Cookie will be sent automatically if present
      const response = await fetch("/api/verify-docs-password", {
        method: "GET",
        credentials: "include",
      });

      if (response.ok) {
        setIsAuthenticated(true);
      }
    } catch {
      // Not authenticated, show login form
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setIsLoading(true);

    try {
      const response = await fetch("/api/verify-docs-password", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ password }),
        credentials: "include", // Include cookies in request
      });

      const data = await response.json();

      if (data.success) {
        setIsAuthenticated(true);
        setPassword(""); // Clear password from memory
      } else {
        setError(data.error || "Incorrect password");
      }
    } catch {
      setError("Failed to verify password. Please try again.");
    } finally {
      setIsLoading(false);
    }
  };

  const initSwagger = useCallback(() => {
    if (swaggerReady.current || typeof window === "undefined") return;
    const swagger = (window as typeof window & {
      SwaggerUIBundle?: ((config: {
        url: string;
        dom_id: string;
        presets: unknown[];
        layout: string;
      }) => void) & { presets: { apis: unknown } };
    }).SwaggerUIBundle;
    if (!swagger) return;
    swagger({
      url: "/openapi.yaml",
      dom_id: "#swagger-ui",
      presets: [swagger.presets.apis],
      layout: "BaseLayout",
    });
    swaggerReady.current = true;
  }, []);

  useEffect(() => {
    if (isAuthenticated) {
      initSwagger();
    }
  }, [isAuthenticated, initSwagger]);

  if (isAuthenticated) {
    return (
      <div>
        <link
          rel="stylesheet"
          href="https://unpkg.com/swagger-ui-dist@5/swagger-ui.css"
        />
        <div style={{ padding: "20px", borderBottom: "1px solid #e5e7eb" }}>
          <h1 style={{ margin: 0 }}>FunnelLIFT AI API Documentation</h1>
          <p style={{ color: "#6b7280", marginTop: "8px" }}>
            Authenticated access • Session expires in 1 hour
          </p>
        </div>
        <div id="swagger-ui" />
        <Script
          src="https://unpkg.com/swagger-ui-dist@5/swagger-ui-bundle.js"
          strategy="afterInteractive"
          onLoad={initSwagger}
        />
      </div>
    );
  }

  return (
    <div
      style={{
        padding: "40px 20px",
        maxWidth: "400px",
        margin: "0 auto",
        fontFamily: "system-ui, -apple-system, sans-serif",
      }}
    >
      <form onSubmit={handleSubmit}>
        <h2 style={{ marginBottom: "8px" }}>API Documentation</h2>
        <p style={{ color: "#6b7280", marginBottom: "24px" }}>
          Enter password to view protected API docs
        </p>

        <div style={{ marginBottom: "16px" }}>
          <label
            htmlFor="password"
            style={{
              display: "block",
              marginBottom: "8px",
              fontWeight: 500,
            }}
          >
            Password
          </label>
          <input
            id="password"
            type="password"
            value={password}
            onChange={e => setPassword(e.target.value)}
            disabled={isLoading}
            style={{
              width: "100%",
              padding: "10px 12px",
              border: "1px solid #d1d5db",
              borderRadius: "6px",
              fontSize: "16px",
              boxSizing: "border-box",
            }}
            placeholder="Enter password"
            autoComplete="off"
          />
        </div>

        {error && (
          <div
            style={{
              padding: "12px",
              marginBottom: "16px",
              backgroundColor: "#fef2f2",
              border: "1px solid #fecaca",
              borderRadius: "6px",
              color: "#991b1b",
              fontSize: "14px",
            }}
          >
            {error}
          </div>
        )}

        <button
          type="submit"
          disabled={isLoading || !password}
          style={{
            width: "100%",
            padding: "10px 16px",
            backgroundColor: isLoading || !password ? "#9ca3af" : "#3b82f6",
            color: "white",
            border: "none",
            borderRadius: "6px",
            fontSize: "16px",
            fontWeight: 500,
            cursor: isLoading || !password ? "not-allowed" : "pointer",
            transition: "background-color 0.2s",
          }}
        >
          {isLoading ? "Verifying..." : "Access Documentation"}
        </button>
      </form>

      <div
        style={{
          marginTop: "24px",
          padding: "16px",
          backgroundColor: "#f3f4f6",
          borderRadius: "6px",
          fontSize: "14px",
          color: "#4b5563",
        }}
      >
        <p style={{ margin: 0 }}>
          <strong>Security Note:</strong> Sessions expire after 1 hour of
          inactivity. Password verification happens server-side with secure
          HTTP-only cookies.
        </p>
      </div>
    </div>
  );
};

export default ApiDocsProtected;
