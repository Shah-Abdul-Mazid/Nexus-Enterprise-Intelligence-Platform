"use client";

import React, { useMemo, useState } from "react";
import { CHANGES_LOG, ChangeLogEntry } from "@/data/changesLog";
import { Clock, FileCode2, GitCommit, History, Search } from "lucide-react";

const CATEGORY_COLORS: Record<ChangeLogEntry["category"], string> = {
  "Audit & Fixes": "border-amber-400/30 bg-amber-400/10 text-amber-200",
  Deployment: "border-emerald-400/30 bg-emerald-400/10 text-emerald-200",
  "Signature & UX": "border-violet-400/30 bg-violet-400/10 text-violet-200",
  "Routing & Failover": "border-sky-400/30 bg-sky-400/10 text-sky-200",
  "Security & Proxy": "border-rose-400/30 bg-rose-400/10 text-rose-200",
  "Swagger & Agents": "border-cyan-400/30 bg-cyan-400/10 text-cyan-200",
  "LLM Provider": "border-indigo-400/30 bg-indigo-400/10 text-indigo-200",
  "Auth & Session": "border-orange-400/30 bg-orange-400/10 text-orange-200",
  "Scraping & UI": "border-teal-400/30 bg-teal-400/10 text-teal-200",
  SEO: "border-fuchsia-400/30 bg-fuchsia-400/10 text-fuchsia-200",
};

export const ChangeLogTab: React.FC = () => {
  const [selectedCategory, setSelectedCategory] = useState<string>("All");
  const [searchQuery, setSearchQuery] = useState<string>("");

  const categories = useMemo(
    () => ["All", ...Array.from(new Set(CHANGES_LOG.map((entry) => entry.category)))],
    [],
  );

  const filteredEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return CHANGES_LOG.filter((entry) => {
      const matchesCategory =
        selectedCategory === "All" || entry.category === selectedCategory;
      if (!matchesCategory) return false;
      if (!q) return true;
      return (
        entry.title.toLowerCase().includes(q) ||
        entry.summary.toLowerCase().includes(q) ||
        entry.commit.toLowerCase().includes(q) ||
        entry.files.some((file) => file.toLowerCase().includes(q))
      );
    });
  }, [selectedCategory, searchQuery]);

  return (
    <div className="mx-auto max-w-6xl space-y-6 pb-20 md:pb-0">
      <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
        <div>
          <p className="mb-2 flex items-center gap-2 text-xs font-medium text-sky-200">
            <History size={15} />
            Admin-only audit &amp; release history
          </p>
          <h2 className="text-3xl font-semibold">Platform Change Log</h2>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-400">
            Track every security, backend, AI pipeline, and UI update deployed to{" "}
            <code className="rounded bg-white/[0.06] px-1.5 py-0.5 text-xs text-sky-200">
              origin/main
            </code>
            . Visible exclusively to administrators.
          </p>
        </div>

        <div className="flex items-center gap-2 rounded-lg border border-white/10 bg-white/[0.04] px-3 py-2 text-sm">
          <Search size={15} className="text-slate-500" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Filter commits, files, or notes..."
            className="w-60 bg-transparent text-sm text-slate-100 outline-none placeholder:text-slate-600"
          />
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        {categories.map((cat) => {
          const active = selectedCategory === cat;
          return (
            <button
              key={cat}
              onClick={() => setSelectedCategory(cat)}
              className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                active
                  ? "border-sky-400/40 bg-sky-500/20 text-sky-100"
                  : "border-white/10 bg-white/[0.03] text-slate-400 hover:bg-white/[0.06] hover:text-slate-200"
              }`}
            >
              {cat}
            </button>
          );
        })}
      </div>

      <div className="space-y-4">
        {filteredEntries.map((entry) => (
          <article
            key={entry.commit}
            className="rounded-lg border border-white/10 bg-[#101218] p-5 transition-colors hover:border-white/20"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="inline-flex items-center gap-1.5 rounded-md border border-white/10 bg-white/[0.04] px-2.5 py-1 font-mono text-xs text-sky-300">
                  <GitCommit size={13} />
                  {entry.commit}
                </span>
                <span
                  className={`rounded-md border px-2.5 py-0.5 text-xs font-medium ${CATEGORY_COLORS[entry.category]}`}
                >
                  {entry.category}
                </span>
              </div>
              <span className="inline-flex items-center gap-1.5 text-xs text-slate-500">
                <Clock size={12} />
                {entry.timestamp}
              </span>
            </div>

            <h3 className="mt-3 text-base font-semibold text-white">
              {entry.title}
            </h3>
            <p className="mt-1.5 text-sm leading-6 text-slate-400">
              {entry.summary}
            </p>

            <div className="mt-4 flex flex-wrap gap-2">
              {entry.files.map((file) => (
                <span
                  key={file}
                  className="inline-flex items-center gap-1.5 rounded-md border border-white/10 bg-black/30 px-2.5 py-1 font-mono text-[11px] text-slate-300"
                >
                  <FileCode2 size={12} className="text-slate-500" />
                  {file}
                </span>
              ))}
            </div>
          </article>
        ))}

        {filteredEntries.length === 0 && (
          <div className="rounded-lg border border-white/10 bg-[#101218] px-6 py-12 text-center text-sm text-slate-500">
            No change log entries match your filter.
          </div>
        )}
      </div>
    </div>
  );
};
