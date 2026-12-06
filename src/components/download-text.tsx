"use client";

export function DownloadText({ filename, text, label }: { filename: string; text: string; label: string }) {
  return (
    <button
      type="button"
      className="text-sm font-medium text-signal"
      onClick={() => {
        const blob = new Blob([text], { type: "text/markdown;charset=utf-8" });
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        link.download = filename;
        link.click();
        URL.revokeObjectURL(url);
      }}
    >
      {label}
    </button>
  );
}
