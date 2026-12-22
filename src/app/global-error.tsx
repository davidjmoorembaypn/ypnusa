"use client";

import { useEffect } from "react";

export default function GlobalError({
  error,
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  useEffect(() => {
    console.error("[global-error-boundary]", {
      message: error.message,
      digest: error.digest,
    });
  }, [error]);

  return (
    <html lang="en">
      <body
        style={{
          margin: 0,
          minHeight: "100vh",
          background: "#f8fafc",
          color: "#0f172a",
          fontFamily:
            "Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif",
        }}
      >
        <title>YPN USA App error</title>
        <main
          style={{
            minHeight: "100vh",
            display: "grid",
            placeItems: "center",
            padding: "48px 24px",
          }}
        >
          <section
            style={{
              width: "min(100%, 640px)",
              border: "1px solid #e2e8f0",
              borderRadius: 28,
              background: "#ffffff",
              boxShadow: "0 18px 40px -24px rgba(15, 23, 42, 0.25)",
              padding: 32,
            }}
          >
            <p
              style={{
                margin: "0 0 18px",
                color: "#5b21b6",
                fontSize: 13,
                fontWeight: 700,
                letterSpacing: "0.28em",
                textTransform: "uppercase",
              }}
            >
              YPN USA
            </p>
            <h1 style={{ margin: "0 0 12px", fontSize: 32, lineHeight: 1.1 }}>
              The app needs a quick refresh.
            </h1>
            <p style={{ margin: "0 0 24px", color: "#334155", lineHeight: 1.7 }}>
              We caught the failure before it broke the whole experience. Try again to reload the app shell.
            </p>
            {error.digest ? (
              <p style={{ margin: "0 0 24px", color: "#475569", fontSize: 12 }}>
                Reference: {error.digest}
              </p>
            ) : null}
            <button
              type="button"
              onClick={() => retry()}
              style={{
                border: 0,
                borderRadius: 999,
                background: "#047857",
                color: "#ffffff",
                cursor: "pointer",
                fontWeight: 700,
                padding: "12px 20px",
              }}
            >
              Try again
            </button>
          </section>
        </main>
      </body>
    </html>
  );
}
