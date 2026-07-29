import { API_BASE } from "@/lib/api";
import { useState, useRef, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { 
  Download, Settings, LogOut, 
  Layers, Plus, Eye, CheckCircle2, FileSpreadsheet, FileText, FileType2,
  Shield, Unlock, ArrowLeft, X
} from "lucide-react";

type OperationMode = "mask" | "unmask";
type FileTypeCategory = "excel" | "doc" | "pdf" | null;

const FILE_TYPE_CONFIG: Record<
  Exclude<FileTypeCategory, null>,
  {
    label: string;
    shortLabel: string;
    description: string;
    accept: string;
    extensions: string[];
    icon: "excel" | "doc" | "pdf";
    color: string;
    bg: string;
    border: string;
    maskEndpoint: string;
    unmaskEndpoint: string;
    previewEndpoint: string;
  }
> = {
  excel: {
    label: "Excel Spreadsheet",
    shortLabel: "Excel",
    description: "CSV, XLS, and XLSX tabular data with column-level masking strategies.",
    accept: ".csv,.xls,.xlsx",
    extensions: ["csv", "xls", "xlsx"],
    icon: "excel",
    color: "text-emerald-700",
    bg: "bg-emerald-50",
    border: "border-emerald-200",
    maskEndpoint: `${API_BASE}/masking/excel/mask`,
    unmaskEndpoint: `${API_BASE}/unmasking/excel`,
    previewEndpoint: `${API_BASE}/masking/excel/preview`,
  },
  doc: {
    label: "Word Document",
    shortLabel: "Word Doc",
    description: "DOCX unstructured documents with automatic PII entity detection.",
    accept: ".docx,.doc",
    extensions: ["docx", "doc"],
    icon: "doc",
    color: "text-blue-700",
    bg: "bg-blue-50",
    border: "border-blue-200",
    maskEndpoint: `${API_BASE}/masking/doc/mask`,
    unmaskEndpoint: `${API_BASE}/unmasking/doc`,
    previewEndpoint: `${API_BASE}/masking/doc/preview`,
  },
  pdf: {
    label: "PDF Document",
    shortLabel: "PDF",
    description: "PDF files with text extraction and entity-based redaction.",
    accept: ".pdf",
    extensions: ["pdf"],
    icon: "pdf",
    color: "text-rose-700",
    bg: "bg-rose-50",
    border: "border-rose-200",
    maskEndpoint: `${API_BASE}/masking/pdf/mask`,
    unmaskEndpoint: `${API_BASE}/unmasking/pdf`,
    previewEndpoint: `${API_BASE}/masking/pdf/preview`,
  },
};

function FileTypeIcon({ type, className = "h-6 w-6" }: { type: "excel" | "doc" | "pdf"; className?: string }) {
  if (type === "excel") return <FileSpreadsheet className={className} />;
  if (type === "doc") return <FileText className={className} />;
  return <FileType2 className={className} />;
}

export default function SaaSDataMasking() {
  const navigate = useNavigate();

  // Distinct Top-Level Operating Studio: Masking or Unmasking
  const [operationMode, setOperationMode] = useState<OperationMode>("mask");

  // Selected format inside the current studio
  const [fileType, setFileType] = useState<FileTypeCategory>(null);

  const [file, setFile] = useState<File | null>(null);
  const [files, setFiles] = useState<File[]>([]);
  const [activeFileIndex, setActiveFileIndex] = useState<number>(0);
  const [columns, setColumns] = useState<{ name: string; strategy: string }[]>([]);
  const [previewData, setPreviewData] = useState<any[]>([]);
  const [isUploading, setIsUploading] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);

  // Unstructured Preview State
  const [isUnstructured, setIsUnstructured] = useState(false);
  const [previewText, setPreviewText] = useState("");
  const [detectedEntities, setDetectedEntities] = useState<any[]>([]);

  // Admin State
  const [userEmail, setUserEmail] = useState<string>("john@abc.com");
  const [activeTab, setActiveTab] = useState<"suite" | "admin">("suite");
  const [adminStats, setAdminStats] = useState<{
    total_users: number;
    active_users: number;
    uploads: number;
    masks: number;
  } | null>(null);
  const [activityLogs, setActivityLogs] = useState<any[]>([]);
  const [isLoadingLogs, setIsLoadingLogs] = useState<boolean>(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const addMoreInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const email = localStorage.getItem("user_email") || "john@abc.com";
    setUserEmail(email);
    if (email === "admin@admin.com") {
      setActiveTab("admin");
    } else {
      setActiveTab("suite");
    }
  }, []);

  useEffect(() => {
    if (activeTab === "admin" && userEmail === "admin@admin.com") {
      fetchAdminData();
    }
  }, [activeTab, userEmail]);

  const fetchAdminData = async () => {
    setIsLoadingLogs(true);
    try {
      const statsResp = await fetch(`${API_BASE}/users/report`);
      if (statsResp.ok) {
        const stats = await statsResp.json();
        setAdminStats(stats);
      }

      const logsResp = await fetch(`${API_BASE}/admin/logs`);
      if (logsResp.ok) {
        const logs = await logsResp.json();
        setActivityLogs(logs);
      }
    } catch (err) {
      console.error("Failed to load admin data:", err);
    } finally {
      setIsLoadingLogs(false);
    }
  };

  const formatFileSize = (bytes: number) => {
    if (!bytes || bytes === 0) return "0 B";
    const k = 1024;
    const sizes = ["B", "KB", "MB", "GB"];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + " " + sizes[i];
  };

  const getFileExtension = (name: string) =>
    name.split(".").pop()?.toLowerCase() || "";

  const isFileAllowedForType = (f: File, type: Exclude<FileTypeCategory, null>) => {
    const ext = getFileExtension(f.name);
    return FILE_TYPE_CONFIG[type].extensions.includes(ext);
  };

  const filterFilesForType = (selected: File[], type: Exclude<FileTypeCategory, null>) => {
    const valid = selected.filter((f) => isFileAllowedForType(f, type));
    const rejected = selected.filter((f) => !isFileAllowedForType(f, type));
    if (rejected.length > 0) {
      const cfg = FILE_TYPE_CONFIG[type];
      alert(
        `${rejected.length} file(s) were skipped. Only ${cfg.accept} files are allowed for ${cfg.label}.`
      );
    }
    return valid;
  };

  const inspectFile = async (targetFile: File) => {
    setFile(targetFile);
    setIsUploading(true);

    const formData = new FormData();
    formData.append("file", targetFile);

    try {
      const endpoint = fileType ? FILE_TYPE_CONFIG[fileType].previewEndpoint : `${API_BASE}/masking/upload-schema`;

      const response = await fetch(endpoint, {
        method: "POST",
        body: formData,
        headers: {
          "x-user-email": userEmail,
        },
      });

      if (!response.ok) {
        let errorMsg = `Server error (${response.status})`;
        try {
          const errData = await response.json();
          if (errData?.error?.message) errorMsg = errData.error.message;
        } catch (_) {}
        throw new Error(errorMsg);
      }

      const data = await response.json();

      if (data.is_unstructured) {
        setIsUnstructured(true);
        setPreviewText(data.preview_text || "");
        setDetectedEntities(data.detected_entities || []);
        setColumns([]);
        setPreviewData([]);
      } else {
        setIsUnstructured(false);
        setPreviewText("");
        setDetectedEntities([]);
        const cols = (data.columns || []).map((c: { name: string; suggested_strategy: string }) => ({
          name: c.name,
          strategy: c.suggested_strategy,
        }));
        setColumns(cols);
        setPreviewData(data.preview_data || []);
      }
    } catch (err) {
      console.error("Failed to parse schema", err);
      alert("Failed to read the file. Ensure the backend is running and the file type is supported.");
    } finally {
      setIsUploading(false);
    }
  };

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!fileType || !e.target.files || e.target.files.length === 0) return;
    const selectedFiles = filterFilesForType(Array.from(e.target.files), fileType);
    e.target.value = "";
    if (selectedFiles.length === 0) return;

    setFiles(selectedFiles);
    setActiveFileIndex(0);
    await inspectFile(selectedFiles[0]);
  };

  const handleAddMoreFiles = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!fileType || !e.target.files || e.target.files.length === 0) return;
    const newFiles = filterFilesForType(Array.from(e.target.files), fileType);
    e.target.value = "";
    if (newFiles.length === 0) return;

    const combined = [...files, ...newFiles];
    setFiles(combined);
    if (!file && combined.length > 0) {
      setActiveFileIndex(0);
      await inspectFile(combined[0]);
    }
  };

  const handleSwitchActiveFile = async (index: number) => {
    if (index >= 0 && index < files.length) {
      setActiveFileIndex(index);
      await inspectFile(files[index]);
    }
  };

  const handleRemoveFile = async (indexToRemove: number) => {
    const updated = files.filter((_, idx) => idx !== indexToRemove);
    setFiles(updated);

    if (updated.length === 0) {
      clearFileState();
    } else {
      let nextIndex = activeFileIndex;
      if (indexToRemove === activeFileIndex) {
        nextIndex = Math.min(indexToRemove, updated.length - 1);
        setActiveFileIndex(nextIndex);
        await inspectFile(updated[nextIndex]);
      } else if (indexToRemove < activeFileIndex) {
        setActiveFileIndex(activeFileIndex - 1);
      }
    }
  };

  const handleProcess = async () => {
    if (!file && files.length === 0) return;

    setIsProcessing(true);

    const formData = new FormData();
    if (files.length > 1) {
      files.forEach((f) => formData.append("files", f));
    } else if (file) {
      formData.append("file", file);
    }

    const isMask = operationMode === "mask";
    let endpoint = isMask
      ? `${API_BASE}/masking/mask-file`
      : `${API_BASE}/unmasking/unmask-file`;

    if (fileType) {
      endpoint = isMask
        ? FILE_TYPE_CONFIG[fileType].maskEndpoint
        : FILE_TYPE_CONFIG[fileType].unmaskEndpoint;
    }

    if (isMask) {
      if (!isUnstructured && file) {
        const rules = columns.map((c) => ({
          table_name: file.name,
          column_name: c.name,
          masking_strategy: c.strategy,
        }));
        formData.append("rules", JSON.stringify(rules));

        try {
          const previewReq = {
            data: previewData,
            rules: rules,
          };
          const previewResp = await fetch(`${API_BASE}/masking/preview`, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "x-user-email": userEmail,
            },
            body: JSON.stringify(previewReq),
          });
          const previewDataJson = await previewResp.json();
          setPreviewData(previewDataJson.preview_data || []);
        } catch (previewErr) {
          console.error("Failed to fetch masked preview", previewErr);
        }
      }
    }

    try {
      const response = await fetch(endpoint, {
        method: "POST",
        body: formData,
        headers: {
          "x-user-email": userEmail,
        },
      });

      if (!response.ok) {
        let errMsg = "Processing failed";
        try {
          const errJson = await response.json();
          if (errJson?.error?.message) {
            errMsg = errJson.error.message;
          }
        } catch (_) {}
        throw new Error(errMsg);
      }

      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;

      if (!isMask) {
        let dlName = file ? file.name : "document";
        if (files.length > 1) {
          dlName = `Unmasked_${FILE_TYPE_CONFIG[fileType || "excel"]?.shortLabel || "Files"}_${Date.now()}.zip`;
        } else if (dlName.startsWith("Masked_")) {
          dlName = dlName.replace("Masked_", "Unmasked_");
        } else {
          dlName = "Unmasked_" + dlName;
        }
        a.download = dlName;
      } else {
        if (files.length > 1) {
          a.download = `Masked_${FILE_TYPE_CONFIG[fileType || "excel"]?.shortLabel || "Files"}_${Date.now()}.zip`;
        } else {
          a.download = `Masked_${file ? file.name : "document"}`;
        }
      }

      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      console.error("Download failed", err);
      alert(err instanceof Error ? err.message : "Failed to process the file.");
    } finally {
      setIsProcessing(false);
    }
  };

  const handleLogout = () => {
    localStorage.removeItem("user_email");
    navigate("/login");
  };

  const clearFileState = () => {
    setFile(null);
    setFiles([]);
    setActiveFileIndex(0);
    setColumns([]);
    setPreviewData([]);
    setIsUnstructured(false);
    setPreviewText("");
    setDetectedEntities([]);
  };

  const switchStudioMode = (mode: OperationMode) => {
    clearFileState();
    setFileType(null);
    setOperationMode(mode);
  };

  const selectFileType = (type: FileTypeCategory) => {
    clearFileState();
    setFileType(type);
  };

  const typeConfig = fileType ? FILE_TYPE_CONFIG[fileType] : null;
  const isMaskMode = operationMode === "mask";
  const modeLabel = isMaskMode ? "Masking" : "Unmasking";
  const modeAction = isMaskMode ? "Mask" : "Unmask";

  return (
    <div className="min-h-screen bg-[#fbf9f8] text-[#333333] font-sans">
      <header className="bg-white border-b border-[#E5E7EB] px-8 py-4 flex items-center justify-between shadow-sm sticky top-0 z-50">
        <div className="flex items-center space-x-8">
          <div className="flex items-center space-x-3 cursor-pointer" onClick={() => switchStudioMode("mask")}>
            <img
              src="/growth_partner_login.ico"
              alt="Data Masking Logo"
              className="h-8 w-auto object-contain"
            />
            <span className="text-xl font-semibold tracking-tight text-[#0F2747]">Data Protection</span>
          </div>

          {/* Top-Level Dedicated Studio Switcher Tabs */}
          {userEmail !== "admin@admin.com" && (
            <div className="flex items-center bg-[#f6f3f2] p-1 rounded-lg border border-[#E5E7EB]">
              <button
                type="button"
                onClick={() => switchStudioMode("mask")}
                className={`flex items-center space-x-2 px-4 py-2 rounded-md text-sm font-semibold transition-all duration-200 cursor-pointer ${
                  isMaskMode
                    ? "bg-[#0F2747] text-white shadow-sm"
                    : "text-[#5d5f5f] hover:text-[#0F2747] hover:bg-white/60"
                }`}
              >
                <Shield className="h-4 w-4" />
                <span>Masking Studio</span>
              </button>

              <button
                type="button"
                onClick={() => switchStudioMode("unmask")}
                className={`flex items-center space-x-2 px-4 py-2 rounded-md text-sm font-semibold transition-all duration-200 cursor-pointer ${
                  !isMaskMode
                    ? "bg-[#3B82F6] text-white shadow-sm"
                    : "text-[#5d5f5f] hover:text-[#004395] hover:bg-white/60"
                }`}
              >
                <Unlock className="h-4 w-4" />
                <span>Unmasking Studio</span>
              </button>
            </div>
          )}
        </div>

        <div className="flex items-center space-x-4">
          <div className="text-sm text-[#5d5f5f]">
            Logged in as: <span className="font-semibold text-[#0F2747]">{userEmail}</span>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={() => navigate("/account")}
            className="border-gray-200 text-[#0F2747] hover:bg-gray-50 cursor-pointer"
          >
            <Settings className="h-4 w-4 mr-2" /> Account
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={handleLogout}
            className="border-red-200 text-red-600 hover:bg-red-50 cursor-pointer"
          >
            <LogOut className="h-4 w-4 mr-2" /> Sign Out
          </Button>
        </div>
      </header>

      <main className="container mx-auto px-8 py-10 space-y-10 max-w-[1280px]">
        {userEmail !== "admin@admin.com" ? (
          <>
            {/* Header Title Banner */}
            <div className="flex justify-between items-end flex-wrap gap-4 border-b border-[#E5E7EB] pb-6">
              <div className="space-y-2">
                <div className="flex items-center space-x-3">
                  <div
                    className={`p-2.5 rounded-xl text-white shadow-sm ${
                      isMaskMode ? "bg-[#0F2747]" : "bg-[#3B82F6]"
                    }`}
                  >
                    {isMaskMode ? <Shield className="h-6 w-6" /> : <Unlock className="h-6 w-6" />}
                  </div>
                  <div>
                    <h1 className="text-3xl font-bold tracking-tight text-[#0F2747]">
                      {isMaskMode ? "Data Masking Studio" : "Data Unmasking Studio"}
                    </h1>
                    <p className="text-base text-[#5d5f5f]">
                      {isMaskMode
                        ? "Anonymize sensitive PII elements in Excel, Word, or PDF documents."
                        : "Restore original values from previously masked Excel, Word, or PDF documents."}
                    </p>
                  </div>
                </div>
              </div>

              {fileType && (
                <Button
                  variant="outline"
                  onClick={() => {
                    clearFileState();
                    setFileType(null);
                  }}
                  className="border-[#E5E7EB] text-[#0F2747] hover:bg-gray-50 cursor-pointer"
                >
                  <ArrowLeft className="h-4 w-4 mr-2" /> Change Document Format
                </Button>
              )}
            </div>

            {/* Format Selection Cards (Excel, Word, PDF) for Current Studio */}
            {!fileType && (
              <div className="space-y-6 animate-in fade-in duration-300">
                <div className="flex items-center justify-between">
                  <h2 className="text-xl font-bold text-[#0F2747]">
                    Select Document Format for {modeLabel}
                  </h2>
                  <span className="text-xs font-semibold px-3 py-1 rounded-full bg-gray-100 text-gray-700">
                    3 Dedicated Engines Available
                  </span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                  {(Object.keys(FILE_TYPE_CONFIG) as Array<Exclude<FileTypeCategory, null>>).map((key) => {
                    const cfg = FILE_TYPE_CONFIG[key];
                    return (
                      <Card
                        key={key}
                        className={`bg-white border-[#E5E7EB] shadow-sm rounded-xl hover:shadow-lg transition-all duration-200 cursor-pointer group hover:border-current ${cfg.color}`}
                        onClick={() => selectFileType(key)}
                      >
                        <CardContent className="p-8 flex flex-col items-start space-y-5 h-full">
                          <div className={`${cfg.bg} ${cfg.color} p-4 rounded-xl border ${cfg.border} group-hover:scale-105 transition-transform`}>
                            <FileTypeIcon type={cfg.icon} className="h-8 w-8" />
                          </div>
                          <div className="space-y-2 flex-1">
                            <h3 className="text-xl font-bold text-[#0F2747]">
                              {cfg.label} {modeLabel}
                            </h3>
                            <p className="text-[#5d5f5f] text-sm leading-relaxed">{cfg.description}</p>
                            <p className="text-xs text-gray-400 font-mono pt-1">
                              Accepts: {cfg.accept}
                            </p>
                          </div>
                          <Button
                            className={`w-full ${
                              isMaskMode
                                ? "bg-[#0F2747] hover:bg-[#001130]"
                                : "bg-[#3B82F6] hover:bg-[#004395]"
                            } text-white cursor-pointer`}
                          >
                            Open {cfg.shortLabel} {modeLabel} Engine
                          </Button>
                        </CardContent>
                      </Card>
                    );
                  })}
                </div>
              </div>
            )}

            {/* STEP 2: Selected Format Studio View */}
            {fileType && typeConfig && (
              <div className="space-y-8 animate-in fade-in duration-300">
                {/* Format Engine Header */}
                <div className="flex flex-wrap items-center justify-between gap-4 bg-white p-6 rounded-xl border border-[#E5E7EB] shadow-sm">
                  <div className="flex items-center space-x-4">
                    <div className={`${typeConfig.bg} ${typeConfig.color} p-3 rounded-xl border ${typeConfig.border}`}>
                      <FileTypeIcon type={typeConfig.icon} className="h-7 w-7" />
                    </div>
                    <div>
                      <div className="flex items-center space-x-2">
                        <h2 className="text-2xl font-bold text-[#0F2747]">
                          {typeConfig.label} {modeLabel} Studio
                        </h2>
                        <span
                          className={`text-xs font-bold px-2.5 py-0.5 rounded-full ${
                            isMaskMode
                              ? "bg-[#0F2747] text-white"
                              : "bg-[#3B82F6] text-white"
                          }`}
                        >
                          {modeLabel} Engine
                        </span>
                      </div>
                      <p className="text-sm text-[#5d5f5f] mt-0.5">
                        {isMaskMode
                          ? `Upload ${typeConfig.shortLabel} file(s) to execute dedicated PII detection and masking.`
                          : `Upload previously masked ${typeConfig.shortLabel} file(s) to execute dedicated token unmasking.`}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center space-x-3">
                    <Button
                      onClick={() => fileInputRef.current?.click()}
                      size="lg"
                      className={`${
                        isMaskMode
                          ? "bg-[#0F2747] hover:bg-[#001130]"
                          : "bg-[#3B82F6] hover:bg-[#004395]"
                      } text-white shadow-sm rounded-md transition-all duration-200 cursor-pointer`}
                    >
                      + Upload {typeConfig.shortLabel} File(s)
                    </Button>
                    <input
                      type="file"
                      ref={fileInputRef}
                      onChange={handleFileSelect}
                      className="hidden"
                      accept={typeConfig.accept}
                      multiple
                    />
                  </div>
                </div>

                {isUploading && (
                  <div className="flex items-center space-x-3 text-[#3B82F6] font-medium bg-[#f0f5ff] p-4 rounded-xl border border-[#b2c7f0] animate-pulse">
                    <div className="w-4 h-4 rounded-full border-2 border-[#3B82F6] border-t-transparent animate-spin"></div>
                    <span>Parsing {typeConfig.shortLabel} document structure in {modeLabel} engine...</span>
                  </div>
                )}

                {/* Batch File Selection Panel */}
                {files.length > 0 && !isUploading && (
                  <Card className="bg-white border-[#E5E7EB] shadow-sm rounded-xl overflow-hidden">
                    <CardHeader className="bg-[#fbf9f8] border-b border-[#E5E7EB] py-4 px-6 flex flex-row items-center justify-between flex-wrap gap-3">
                      <div className="flex items-center space-x-3">
                        <div
                          className={`${
                            isMaskMode ? "bg-[#0F2747]" : "bg-[#3B82F6]"
                          } text-white p-2 rounded-md shadow-sm`}
                        >
                          <Layers className="h-5 w-5" />
                        </div>
                        <div>
                          <div className="flex items-center space-x-2 flex-wrap gap-1">
                            <CardTitle className="text-lg font-semibold text-[#0F2747]">
                              Active {typeConfig.shortLabel} Batch ({files.length} Files)
                            </CardTitle>
                            {files.length > 1 && (
                              <span className="text-xs font-bold bg-[#3B82F6] text-white px-2.5 py-0.5 rounded-full">
                                ZIP Batch Mode
                              </span>
                            )}
                          </div>
                          <CardDescription className="text-xs text-[#5d5f5f] mt-0.5">
                            Targeted for {modeLabel.toLowerCase()} in {typeConfig.label} engine.
                          </CardDescription>
                        </div>
                      </div>

                      <div className="flex items-center space-x-2">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => addMoreInputRef.current?.click()}
                          className="text-xs border-[#0F2747] text-[#0F2747] hover:bg-[#f6f3f2] cursor-pointer"
                        >
                          <Plus className="h-3.5 w-3.5 mr-1" /> Add Files
                        </Button>
                        <input
                          type="file"
                          ref={addMoreInputRef}
                          onChange={handleAddMoreFiles}
                          className="hidden"
                          accept={typeConfig.accept}
                          multiple
                        />
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={clearFileState}
                          className="text-xs text-red-600 hover:bg-red-50 cursor-pointer"
                        >
                          Clear All
                        </Button>
                      </div>
                    </CardHeader>

                    <CardContent className="p-4 bg-white">
                      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
                        {files.map((f, idx) => {
                          const isSelected = idx === activeFileIndex;
                          const ext = getFileExtension(f.name);

                          return (
                            <div
                              key={`${f.name}-${idx}`}
                              onClick={() => handleSwitchActiveFile(idx)}
                              className={`group relative p-3 rounded-lg border text-left transition-all duration-200 cursor-pointer flex flex-col justify-between ${
                                isSelected
                                  ? "bg-[#f0f5ff] border-[#3B82F6] ring-2 ring-[#3B82F6]/20 shadow-sm"
                                  : "bg-[#fbf9f8] border-[#E5E7EB] hover:bg-[#f6f3f2] hover:border-gray-400"
                              }`}
                            >
                              <div className="flex items-start justify-between space-x-2">
                                <div className="flex items-center space-x-2 min-w-0">
                                  <div className={`p-1.5 rounded ${typeConfig.bg} ${typeConfig.color}`}>
                                    <FileTypeIcon type={typeConfig.icon} className="h-4 w-4" />
                                  </div>
                                  <div className="min-w-0">
                                    <p className="text-xs font-semibold text-[#0F2747] truncate" title={f.name}>
                                      {f.name}
                                    </p>
                                    <p className="text-[10px] text-[#5d5f5f]">
                                      {formatFileSize(f.size)} • <span className="uppercase font-mono">{ext}</span>
                                    </p>
                                  </div>
                                </div>

                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleRemoveFile(idx);
                                  }}
                                  className="opacity-60 group-hover:opacity-100 hover:text-red-600 p-1 text-gray-400 rounded hover:bg-white transition-opacity cursor-pointer"
                                  title="Remove file"
                                >
                                  <X className="h-3.5 w-3.5" />
                                </button>
                              </div>

                              <div className="mt-3 flex items-center justify-between pt-2 border-t border-gray-100">
                                {isSelected ? (
                                  <span className="inline-flex items-center text-[10px] font-bold text-[#3B82F6]">
                                    <Eye className="h-3 w-3 mr-1" /> Inspecting
                                  </span>
                                ) : (
                                  <span className="text-[10px] text-gray-400 group-hover:text-gray-600">
                                    Click to preview
                                  </span>
                                )}
                                <span
                                  className={`text-[9px] px-1.5 py-0.5 rounded font-mono uppercase ${typeConfig.bg} ${typeConfig.color} border ${typeConfig.border}`}
                                >
                                  {typeConfig.shortLabel}
                                </span>
                              </div>
                            </div>
                          );
                        })}
                      </div>

                      {files.length > 1 && (
                        <div className="mt-3 p-3 bg-[#f0f5ff] border border-[#b2c7f0] rounded-md text-xs text-[#004395] flex items-center space-x-2">
                          <CheckCircle2 className="h-4 w-4 flex-shrink-0 text-[#3B82F6]" />
                          <span>
                            <strong>Batch Mode Active:</strong> All {files.length} {typeConfig.shortLabel} files will be
                            processed into a single ZIP archive by the {modeLabel} engine.
                          </span>
                        </div>
                      )}
                    </CardContent>
                  </Card>
                )}

                {/* Document Inspection & Execution Panel */}
                {file && !isUploading && (
                  isUnstructured ? (
                    <div className="space-y-8">
                      <div className="flex items-center justify-between">
                        <h2 className="text-2xl font-semibold text-[#0F2747]">
                          {typeConfig.shortLabel} {modeLabel} Document Inspection
                        </h2>
                        <span className="text-sm font-medium text-[#0F2747] bg-[#e4e2e1] px-3.5 py-1 rounded-full flex items-center space-x-1">
                          <span>Target Document:</span>
                          <span className="font-bold">{file.name}</span>
                          {files.length > 1 && (
                            <span className="text-xs text-[#5d5f5f]">
                              ({activeFileIndex + 1} of {files.length})
                            </span>
                          )}
                        </span>
                      </div>

                      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
                        <Card className="lg:col-span-2 shadow-sm border-[#E5E7EB] bg-white rounded-xl">
                          <CardHeader className="border-b border-[#E5E7EB] pb-5 pt-6 px-6">
                            <CardTitle className="text-xl font-semibold text-[#0F2747]">
                              Document Text Stream
                            </CardTitle>
                            <CardDescription className="text-sm text-[#5d5f5f] mt-1">
                              Extracted text from <strong>{file.name}</strong>.
                            </CardDescription>
                          </CardHeader>
                          <CardContent className="p-6 bg-[#fcfbfa]">
                            <div className="max-h-[500px] overflow-y-auto pr-2 border border-[#E5E7EB] rounded bg-white p-6 shadow-inner">
                              <pre className="whitespace-pre-wrap font-sans text-sm text-[#444444] leading-relaxed">
                                {previewText || "Empty document"}
                              </pre>
                            </div>
                          </CardContent>
                        </Card>

                        <Card className="shadow-sm border-[#E5E7EB] bg-white rounded-xl">
                          <CardHeader className="border-b border-[#E5E7EB] pb-5 pt-6 px-6">
                            <CardTitle className="text-xl font-semibold text-[#0F2747]">
                              Detected Entities
                            </CardTitle>
                            <CardDescription className="text-sm text-[#5d5f5f] mt-1">
                              Confidential data elements in {file.name}.
                            </CardDescription>
                          </CardHeader>
                          <CardContent className="p-6">
                            {detectedEntities.length > 0 ? (
                              <div className="space-y-4 max-h-[500px] overflow-y-auto pr-2">
                                {detectedEntities.map((ent, idx) => {
                                  let badgeStyle = "bg-gray-100 text-gray-800 border-gray-200";
                                  if (ent.entity_type === "PERSON")
                                    badgeStyle = "bg-blue-100 text-blue-800 border-blue-200";
                                  else if (ent.entity_type === "EMAIL")
                                    badgeStyle = "bg-purple-100 text-purple-800 border-purple-200";
                                  else if (ent.entity_type === "PHONE")
                                    badgeStyle = "bg-green-100 text-green-800 border-green-200";
                                  else if (["GSTIN", "PAN", "TAN"].includes(ent.entity_type))
                                    badgeStyle = "bg-amber-100 text-amber-800 border-amber-200";
                                  else if (ent.entity_type === "BANK_ACCOUNT")
                                    badgeStyle = "bg-rose-100 text-rose-800 border-rose-200";

                                  return (
                                    <div
                                      key={idx}
                                      className="flex flex-col p-3 border border-[#E5E7EB] rounded bg-[#fbf9f8] hover:bg-[#f6f3f2] transition-colors duration-150"
                                    >
                                      <div className="flex justify-between items-center mb-1.5">
                                        <span
                                          className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${badgeStyle}`}
                                        >
                                          {ent.entity_type}
                                        </span>
                                        <span className="text-[10px] text-[#888888] font-medium">
                                          Conf: {Math.round(ent.confidence * 100)}%
                                        </span>
                                      </div>
                                      <span className="text-xs text-[#333333] font-semibold break-all">
                                        {ent.value}
                                      </span>
                                    </div>
                                  );
                                })}
                              </div>
                            ) : (
                              <div className="flex flex-col items-center justify-center py-12 text-[#888888]">
                                <span className="text-sm font-medium">No PII tokens detected</span>
                                <span className="text-xs mt-1">This document is ready for processing.</span>
                              </div>
                            )}
                          </CardContent>
                        </Card>
                      </div>

                      {/* Execution Action Panel */}
                      <Card
                        className={`shadow-sm rounded-xl ${
                          isMaskMode
                            ? "bg-white border-[#E5E7EB]"
                            : "bg-[#f0f5ff] border-[#b2c7f0]"
                        }`}
                      >
                        <CardContent className="p-8 flex flex-col md:flex-row md:items-center justify-between gap-6">
                          <div className="space-y-2 flex-1">
                            <h3
                              className={`text-xl font-semibold ${
                                isMaskMode ? "text-[#0F2747]" : "text-[#004395]"
                              }`}
                            >
                              Execute Dedicated {modeLabel}
                            </h3>
                            <p className="text-[#5d5f5f] text-sm leading-relaxed">
                              {isMaskMode
                                ? files.length > 1
                                  ? `Anonymize confidential data across all ${files.length} selected ${typeConfig.shortLabel} files.`
                                  : `Anonymize confidential data in ${file.name} using the ${typeConfig.shortLabel} Masking Engine.`
                                : files.length > 1
                                ? `Automatically restore original values across all ${files.length} selected masked ${typeConfig.shortLabel} files via secure Data Vault.`
                                : `Automatically restore original values for ${file.name} using the secure Data Vault Unmasking Engine.`}
                            </p>
                          </div>
                          <Button
                            onClick={handleProcess}
                            disabled={isProcessing}
                            size="lg"
                            className={`min-w-[200px] ${
                              isMaskMode
                                ? "bg-[#0F2747] hover:bg-[#001130]"
                                : "bg-[#3B82F6] hover:bg-[#004395]"
                            } text-white rounded py-6 text-base font-medium shadow-sm cursor-pointer`}
                          >
                            {isProcessing
                              ? `Processing ${modeLabel}...`
                              : files.length > 1
                              ? `Execute ${modeAction} on ${files.length} Files (ZIP)`
                              : `Execute ${modeAction}`}
                          </Button>
                        </CardContent>
                      </Card>
                    </div>
                  ) : columns.length > 0 ? (
                    <div className="space-y-8">
                      <div className="flex items-center justify-between">
                        <h2 className="text-2xl font-semibold text-[#0F2747]">
                          {typeConfig.shortLabel} {modeLabel} Tabular Inspection
                        </h2>
                        <span className="text-sm font-medium text-[#0F2747] bg-[#e4e2e1] px-3.5 py-1 rounded-full flex items-center space-x-1">
                          <span>Target Sheet:</span>
                          <span className="font-bold">{file.name}</span>
                          {files.length > 1 && (
                            <span className="text-xs text-[#5d5f5f]">
                              ({activeFileIndex + 1} of {files.length})
                            </span>
                          )}
                        </span>
                      </div>

                      <Card className="shadow-sm border-[#E5E7EB] bg-white rounded-xl">
                        <CardHeader className="border-b border-[#E5E7EB] pb-5 pt-6 px-6">
                          <CardTitle className="text-xl font-semibold text-[#0F2747]">
                            Excel Data Grid Preview
                          </CardTitle>
                          <CardDescription className="text-sm text-[#5d5f5f] mt-1">
                            Sample grid of <strong>{file.name}</strong>.
                            {isMaskMode && " Configure per-column masking strategies."}
                          </CardDescription>
                        </CardHeader>
                        <CardContent className="p-0">
                          <div className="overflow-x-auto">
                            <Table>
                              <TableHeader className="bg-[#fbf9f8]">
                                <TableRow className="border-b border-[#E5E7EB] hover:bg-transparent">
                                  {columns.map((c) => (
                                    <TableHead
                                      key={c.name}
                                      className="whitespace-nowrap font-semibold text-[#0F2747] py-3 px-6 text-sm"
                                    >
                                      <div className="flex flex-col space-y-1.5 min-w-[120px]">
                                        <span className="text-[#0F2747] font-semibold">{c.name}</span>
                                        {isMaskMode && (
                                          <select
                                            value={c.strategy}
                                            onChange={(e) => {
                                              const newCols = columns.map((col) =>
                                                col.name === c.name
                                                  ? { ...col, strategy: e.target.value }
                                                  : col
                                              );
                                              setColumns(newCols);
                                            }}
                                            className="text-xs font-medium bg-white border border-[#E5E7EB] text-[#0F2747] px-2 py-1 rounded cursor-pointer outline-none focus:border-[#3B82F6] hover:bg-[#fbf9f8] transition-colors"
                                          >
                                            <option value="IGNORE">IGNORE</option>
                                            <option value="MASK">MASK</option>
                                            <option value="SHIFT">SHIFT (Date)</option>
                                          </select>
                                        )}
                                      </div>
                                    </TableHead>
                                  ))}
                                </TableRow>
                              </TableHeader>
                              <TableBody>
                                {previewData.map((row, i) => (
                                  <TableRow
                                    key={i}
                                    className="border-b border-[#E5E7EB] hover:bg-[#f6f3f2] transition-colors"
                                  >
                                    {columns.map((c) => (
                                      <TableCell
                                        key={c.name}
                                        className="whitespace-nowrap py-3 px-6 text-[#333333] text-sm font-medium"
                                      >
                                        {row[c.name]}
                                      </TableCell>
                                    ))}
                                  </TableRow>
                                ))}
                              </TableBody>
                            </Table>
                          </div>
                        </CardContent>
                      </Card>

                      <Card
                        className={`shadow-sm rounded-xl ${
                          isMaskMode
                            ? "bg-white border-[#E5E7EB]"
                            : "bg-[#f0f5ff] border-[#b2c7f0]"
                        }`}
                      >
                        <CardContent className="p-8 flex flex-col md:flex-row md:items-center justify-between gap-6">
                          <div className="space-y-2 flex-1">
                            <h3
                              className={`text-xl font-semibold ${
                                isMaskMode ? "text-[#0F2747]" : "text-[#004395]"
                              }`}
                            >
                              Execute Dedicated Excel {modeLabel}
                            </h3>
                            <p className="text-[#5d5f5f] text-sm leading-relaxed">
                              {isMaskMode
                                ? files.length > 1
                                  ? `Apply column strategies across all ${files.length} selected Excel files.`
                                  : "Apply column strategies using the dedicated Excel Masking Engine."
                                : files.length > 1
                                ? `Automatically restore original values for all ${files.length} masked Excel files via secure Data Vault.`
                                : "Automatically restore original values for this Excel file using the secure Data Vault Unmasking Engine."}
                            </p>
                          </div>
                          <Button
                            onClick={handleProcess}
                            disabled={isProcessing}
                            size="lg"
                            className={`min-w-[200px] ${
                              isMaskMode
                                ? "bg-[#0F2747] hover:bg-[#001130]"
                                : "bg-[#3B82F6] hover:bg-[#004395]"
                            } text-white rounded py-6 text-base font-medium shadow-sm cursor-pointer`}
                          >
                            {isProcessing
                              ? `Processing ${modeLabel}...`
                              : files.length > 1
                              ? `Execute ${modeAction} on ${files.length} Files (ZIP)`
                              : `Execute ${modeAction}`}
                          </Button>
                        </CardContent>
                      </Card>
                    </div>
                  ) : null
                )}

                {/* Empty State */}
                {files.length === 0 && !isUploading && (
                  <Card className="bg-white border-dashed border-2 border-[#E5E7EB] shadow-none rounded-xl">
                    <CardContent className="p-16 flex flex-col items-center justify-center text-center space-y-4">
                      <div className={`${typeConfig.bg} ${typeConfig.color} p-4 rounded-2xl border ${typeConfig.border}`}>
                        <FileTypeIcon type={typeConfig.icon} className="h-10 w-10" />
                      </div>
                      <div className="space-y-1">
                        <h3 className="text-lg font-semibold text-[#0F2747]">
                          No {typeConfig.shortLabel} files selected for {modeLabel}
                        </h3>
                        <p className="text-sm text-[#5d5f5f] max-w-md">
                          Upload one or more {typeConfig.accept} files to begin{" "}
                          {modeLabel.toLowerCase()} in the {typeConfig.shortLabel} engine.
                        </p>
                      </div>
                      <Button
                        onClick={() => fileInputRef.current?.click()}
                        className={`${
                          isMaskMode
                            ? "bg-[#0F2747] hover:bg-[#001130]"
                            : "bg-[#3B82F6] hover:bg-[#004395]"
                        } text-white cursor-pointer`}
                      >
                        Choose {typeConfig.shortLabel} File(s)
                      </Button>
                    </CardContent>
                  </Card>
                )}
              </div>
            )}
          </>
        ) : (
          <>
            {/* Admin Logs Panel View */}
            <div className="flex justify-between items-center flex-wrap gap-4 border-b border-[#E5E7EB] pb-6">
              <div>
                <h1 className="text-4xl font-bold tracking-tight text-[#0F2747]">
                  Administrative Control Panel
                </h1>
                <p className="text-lg text-[#5d5f5f] mt-1">
                  System health metrics, registered users, and system audit logs.
                </p>
              </div>
              <div className="flex items-center space-x-3">
                <Button
                  onClick={() => window.open(`${API_BASE}/admin/logs/download`, "_blank")}
                  className="bg-[#0F2747] hover:bg-[#001130] text-white flex items-center shadow-sm cursor-pointer"
                >
                  <Download className="mr-2 h-4 w-4" /> Export Activity Audit Excel (.xlsx)
                </Button>
                <Button
                  onClick={() => window.open(`${API_BASE}/users/report?format=excel`, "_blank")}
                  className="bg-white border-[#0F2747] text-[#0F2747] hover:bg-[#f6f3f2] flex items-center shadow-sm cursor-pointer"
                >
                  <Download className="mr-2 h-4 w-4" /> Export User Directory Excel (.xlsx)
                </Button>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
              <Card className="shadow-sm border-[#E5E7EB] bg-white rounded-lg hover:shadow-md transition-shadow">
                <CardHeader className="pb-3">
                  <CardDescription className="text-xs uppercase font-bold text-[#5d5f5f] tracking-wider">
                    Total Active Users
                  </CardDescription>
                  <CardTitle className="text-3xl font-bold text-[#0F2747] mt-1">
                    {adminStats ? adminStats.active_users : 0}
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <span className="text-xs text-green-600 font-medium">Currently Authorized Sessions</span>
                </CardContent>
              </Card>

              <Card className="shadow-sm border-[#E5E7EB] bg-white rounded-lg hover:shadow-md transition-shadow">
                <CardHeader className="pb-3">
                  <CardDescription className="text-xs uppercase font-bold text-[#5d5f5f] tracking-wider">
                    Registered Directory
                  </CardDescription>
                  <CardTitle className="text-3xl font-bold text-[#0F2747] mt-1">
                    {adminStats ? adminStats.total_users : 0}
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <span className="text-xs text-[#5d5f5f]">Total User Profiles</span>
                </CardContent>
              </Card>

              <Card className="shadow-sm border-[#E5E7EB] bg-white rounded-lg hover:shadow-md transition-shadow">
                <CardHeader className="pb-3">
                  <CardDescription className="text-xs uppercase font-bold text-[#5d5f5f] tracking-wider">
                    Total Files Analyzed
                  </CardDescription>
                  <CardTitle className="text-3xl font-bold text-[#0F2747] mt-1">
                    {adminStats ? adminStats.uploads : 0}
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <span className="text-xs text-blue-600 font-medium">Accumulated Schema Parse Calls</span>
                </CardContent>
              </Card>

              <Card className="shadow-sm border-[#E5E7EB] bg-white rounded-lg hover:shadow-md transition-shadow">
                <CardHeader className="pb-3">
                  <CardDescription className="text-xs uppercase font-bold text-[#5d5f5f] tracking-wider">
                    Redaction Iterations
                  </CardDescription>
                  <CardTitle className="text-3xl font-bold text-[#0F2747] mt-1">
                    {adminStats ? adminStats.masks : 0}
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <span className="text-xs text-purple-600 font-medium">Successful Mask/Unmask Files</span>
                </CardContent>
              </Card>
            </div>

            <Card className="shadow-sm border-[#E5E7EB] bg-white rounded-lg">
              <CardHeader className="border-b border-[#E5E7EB] pb-5 pt-6 px-6 display-flex justify-between flex-row items-center">
                <div>
                  <CardTitle className="text-xl font-semibold text-[#0F2747]">System Activity Logs</CardTitle>
                  <CardDescription className="text-sm text-[#5d5f5f] mt-1">
                    Complete trail of actions executed on this deployment.
                  </CardDescription>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={fetchAdminData}
                  disabled={isLoadingLogs}
                  className="cursor-pointer"
                >
                  {isLoadingLogs ? "Syncing..." : "Refresh Audit"}
                </Button>
              </CardHeader>
              <CardContent className="p-0">
                <div className="overflow-x-auto max-h-[480px] overflow-y-auto">
                  <Table>
                    <TableHeader className="bg-[#fbf9f8] sticky top-0 z-10">
                      <TableRow className="border-b border-[#E5E7EB] hover:bg-transparent">
                        <TableHead className="py-3 px-6 text-[#0F2747] font-semibold text-sm">
                          Timestamp
                        </TableHead>
                        <TableHead className="py-3 px-6 text-[#0F2747] font-semibold text-sm">
                          User Email
                        </TableHead>
                        <TableHead className="py-3 px-6 text-[#0F2747] font-semibold text-sm">
                          Action Type
                        </TableHead>
                        <TableHead className="py-3 px-6 text-[#0F2747] font-semibold text-sm">
                          Target Context / Document ID
                        </TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {activityLogs.map((log) => (
                        <TableRow
                          key={log.id}
                          className="border-b border-[#E5E7EB] hover:bg-[#f6f3f2] transition-colors"
                        >
                          <TableCell className="py-3.5 px-6 font-mono text-xs text-gray-500 whitespace-nowrap">
                            {log.timestamp}
                          </TableCell>
                          <TableCell className="py-3.5 px-6 text-sm font-semibold text-[#0F2747]">
                            {log.email}
                          </TableCell>
                          <TableCell className="py-3.5 px-6 text-sm">
                            <span
                              style={{
                                padding: "2px 8px",
                                borderRadius: "4px",
                                fontSize: "11px",
                                fontWeight: 700,
                                backgroundColor:
                                  log.action === "LOGIN"
                                    ? "#e0f2fe"
                                    : log.action === "UPLOAD"
                                    ? "#dcfce7"
                                    : log.action === "DOWNLOAD"
                                    ? "#fef3c7"
                                    : "#f5f3ff",
                                color:
                                  log.action === "LOGIN"
                                    ? "#0369a1"
                                    : log.action === "UPLOAD"
                                    ? "#15803d"
                                    : log.action === "DOWNLOAD"
                                    ? "#b45309"
                                    : "#5b21b6",
                              }}
                            >
                              {log.action}
                            </span>
                          </TableCell>
                          <TableCell className="py-3.5 px-6 text-xs text-gray-600 font-mono">
                            {log.document_id}
                          </TableCell>
                        </TableRow>
                      ))}
                      {activityLogs.length === 0 && !isLoadingLogs && (
                        <TableRow>
                          <TableCell colSpan={4} className="py-8 text-center text-[#5d5f5f] text-sm">
                            No logs registered on this deployment.
                          </TableCell>
                        </TableRow>
                      )}
                    </TableBody>
                  </Table>
                </div>
              </CardContent>
            </Card>
          </>
        )}
      </main>
    </div>
  );
}
