"use client"; // Last-resort error screen if even the main layout fails

export default function GlobalError({ retry }: { error: unknown; retry: () => void }) {
  return (
    <html lang="en">
      <body style={{ fontFamily: "sans-serif", padding: 24, color: "#132E2D", fontSize: 18 }}>
        <h1>Something went wrong</h1>
        <p>Check your internet connection, then try again.</p>
        <button
          onClick={() => retry()}
          style={{ background: "#127D78", color: "#fff", border: 0, borderRadius: 12, padding: "14px 24px", fontSize: 18 }}
        >
          Try again
        </button>
      </body>
    </html>
  );
}
