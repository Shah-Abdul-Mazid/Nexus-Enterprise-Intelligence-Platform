"use client";

import { useState, useMemo, useEffect } from "react";
import { api } from "@/lib/api";
import axios from "axios";

export const useDocs = (isAdmin = false) => {
  const [files, setFiles] = useState<string[]>([]);
  const [isUploading, setIsUploading] = useState(false);
  const [scrapeUrl, setScrapeUrl] = useState("");
  const [isScraping, setIsScraping] = useState(false);

  useEffect(() => {
    if (!isAdmin) return;
    let active = true;
    api
      .get("/api/v1/documents")
      .then((res) => {
        if (!active) return;
        const docs = Array.isArray(res.data?.documents) ? res.data.documents : [];
        setFiles(docs.map((d: { source: string }) => d.source).filter(Boolean));
      })
      .catch(() => {
        // Keep empty list if unauthenticated or backend unavailable
      });
    return () => {
      active = false;
    };
  }, [isAdmin]);

  const documentStats = useMemo(() => {
    const pdfs = files.filter((file) =>
      file.toLowerCase().endsWith(".pdf"),
    ).length;
    const tables = files.filter((file) =>
      /\.(csv|xlsx|xls)$/i.test(file),
    ).length;
    const websites = files.filter((file) => file.startsWith("http")).length;

    return { pdfs, tables, websites, total: files.length };
  }, [files]);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files || e.target.files.length === 0) return;
    const file = e.target.files[0];
    const formData = new FormData();
    formData.append("file", file);

    setIsUploading(true);
    try {
      await api.post("/api/v1/upload", formData, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      setFiles((prev) => [...prev, file.name]);
    } catch (error) {
      if (axios.isAxiosError(error) && error.response?.data?.detail) {
        alert(`Upload Failed: ${error.response.data.detail}`);
      } else {
        alert("Failed to upload file. Check if backend is running.");
      }
    } finally {
      setIsUploading(false);
    }
  };

  const handleUrlScrape = async () => {
    const trimmedUrl = scrapeUrl.trim();
    if (!trimmedUrl) return;

    setIsScraping(true);
    try {
      await api.post("/api/v1/scrape", { url: trimmedUrl });
      setFiles((prev) => [...prev, trimmedUrl]);
      setScrapeUrl("");
      alert("Website successfully scraped and indexed.");
    } catch (error) {
      console.error("Scrape error:", error);
      const detail =
        axios.isAxiosError(error) && error.response?.data?.detail
          ? error.response.data.detail
          : "Failed to scrape website. Please check the URL and backend connection.";
      alert(`Scrape Failed: ${detail}`);
    } finally {
      setIsScraping(false);
    }
  };

  const handleDeleteSource = async (source: string) => {
    try {
      await api.delete("/api/v1/documents", { params: { source } });
      setFiles((prev) => prev.filter((f) => f !== source));
    } catch (error) {
      console.error("Delete error:", error);
      const detail =
        axios.isAxiosError(error) && error.response?.data?.detail
          ? error.response.data.detail
          : "Failed to delete document.";
      alert(`Delete Failed: ${detail}`);
    }
  };

  return {
    files,
    setFiles,
    isUploading,
    scrapeUrl,
    setScrapeUrl,
    isScraping,
    documentStats,
    handleFileUpload,
    handleUrlScrape,
    handleDeleteSource,
  };
};
