import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  ArrowUpRight,
  Camera,
  CircleCheck,
  Play,
  RotateCcw,
  Trash2,
  Upload,
  Video,
  XCircle,
} from "lucide-react";
import CameraCaptureModal from "../components/CameraCaptureModal";
import api from "../lib/api";
import {
  MAX_VIDEO_DURATION,
  formatDuration,
  formatFileSize,
  validatePhotoFile,
  validateVideoFile,
} from "../lib/mediaValidation";

export default function AdminIssues() {
  const [params, setParams] = useSearchParams();

  const [items, setItems] = useState([]);
  const [busy, setBusy] = useState("");

  // Resolution modal state
  const [resolving, setResolving] = useState(null); // complaint object
  const [afterPhotoFile, setAfterPhotoFile] = useState(null);
  const [afterPhotoPreview, setAfterPhotoPreview] = useState("");
  const [afterVideoFile, setAfterVideoFile] = useState(null);
  const [afterVideoPreview, setAfterVideoPreview] = useState("");
  const [afterVideoDuration, setAfterVideoDuration] = useState(null);
  const [resolutionNote, setResolutionNote] = useState("");
  const [modalError, setModalError] = useState("");
  const [captureMode, setCaptureMode] = useState(null); // "photo" | "video" | null

  const status = params.get("status") || "";

  async function load() {
    try {
      const r = await api.get("/api/complaints/admin/all", {
        params: { status },
      });

      setItems(r.data.complaints);
    } catch (e) {
      alert(e.response?.data?.message || "Failed to load complaints");
    }
  }

  useEffect(() => {
    load();
  }, [status]);

  useEffect(() => {
    if (!afterPhotoFile) {
      setAfterPhotoPreview("");
      return undefined;
    }
    const url = URL.createObjectURL(afterPhotoFile);
    setAfterPhotoPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [afterPhotoFile]);

  useEffect(() => {
    if (!afterVideoFile) {
      setAfterVideoPreview("");
      return undefined;
    }
    const url = URL.createObjectURL(afterVideoFile);
    setAfterVideoPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [afterVideoFile]);

  async function update(id, newStatus, { photoFile, videoFile, note } = {}) {
    setBusy(id);

    try {
      const fd = new FormData();
      fd.append("status", newStatus);

      if (photoFile) {
        fd.append("afterPhoto", photoFile);
      }
      if (videoFile) {
        fd.append("afterVideo", videoFile);
      }
      if (note && note.trim()) {
        fd.append("resolutionNote", note.trim());
      }

      await api.patch(`/api/complaints/admin/${id}`, fd);

      await load();
      return true;
    } catch (e) {
      alert(e.response?.data?.message || "Update failed");
      return false;
    } finally {
      setBusy("");
    }
  }

  function getStatusStyle(st) {
    switch (st) {
      case "submitted":
        return "bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800";
      case "in_progress":
        return "bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-800";
      case "resolved":
        return "bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800";
      case "cancelled":
        return "bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300 border-red-200 dark:border-red-800";
      default:
        return "bg-slate-50 dark:bg-slate-950 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700";
    }
  }

  function openResolveModal(complaint) {
    setResolving(complaint);
    setAfterPhotoFile(null);
    setAfterVideoFile(null);
    setAfterVideoDuration(null);
    setResolutionNote("");
    setModalError("");
  }

  function closeResolveModal() {
    if (resolving && busy === resolving._id) return;
    setResolving(null);
    setAfterPhotoFile(null);
    setAfterVideoFile(null);
    setAfterVideoDuration(null);
    setResolutionNote("");
    setModalError("");
    setCaptureMode(null);
  }

  function handleAfterPhotoUpload(e) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    const check = validatePhotoFile(file);
    if (!check.ok) {
      setModalError(check.error);
      return;
    }

    setModalError("");
    setAfterPhotoFile(file);
  }

  async function handleAfterVideoUpload(e) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    const check = await validateVideoFile(file);
    if (!check.ok) {
      setModalError(check.error);
      return;
    }

    setModalError("");
    setAfterVideoFile(file);
    setAfterVideoDuration(check.duration);
  }

  function handleCameraCapture(capturedFile, duration) {
    setModalError("");
    if (captureMode === "photo") {
      setAfterPhotoFile(capturedFile);
    } else if (captureMode === "video") {
      setAfterVideoFile(capturedFile);
      setAfterVideoDuration(duration ?? null);
    }
  }

  async function confirmResolve() {
    if (!resolving) return;
    if (!afterPhotoFile) {
      setModalError("Please capture or upload an after photo before resolving.");
      return;
    }

    const ok = await update(resolving._id, "resolved", {
      photoFile: afterPhotoFile,
      videoFile: afterVideoFile,
      note: resolutionNote,
    });

    if (ok) {
      setResolving(null);
      setAfterPhotoFile(null);
      setAfterVideoFile(null);
      setAfterVideoDuration(null);
      setResolutionNote("");
      setModalError("");
    }
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      {/* HEADER */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-slate-900 dark:text-slate-100">
            Complaints
          </h1>

          <p className="mt-1 text-slate-600 dark:text-slate-300">
            Review and resolve civic issues with photo and optional short video proof.
          </p>
        </div>

        {/* STATUS FILTER */}
        <select
          value={status}
          onChange={(e) => {
            const value = e.target.value;
            if (value) {
              setParams({ status: value });
            } else {
              setParams({});
            }
          }}
          className="rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-3 py-2 text-sm outline-none focus:border-teal-600 dark:focus:border-teal-400"
        >
          <option value="">All</option>
          <option value="submitted">Submitted</option>
          <option value="in_progress">In progress</option>
          <option value="resolved">Resolved</option>
          <option value="cancelled">Cancelled</option>
        </select>
      </div>

      {/* COMPLAINTS */}
      <div className="mt-8 space-y-5">
        {items.map((complaint) => (
          <div
            key={complaint._id}
            className="overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-sm"
          >
            {/* CARD CONTENT */}
            <div className="p-5">
              {/* TOP ROW */}
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-bold tracking-wide text-teal-700 dark:text-teal-300">
                    {complaint.complaintId}
                  </p>

                  <h2 className="mt-1 text-lg font-semibold text-slate-900 dark:text-slate-100">
                    {complaint.category}
                  </h2>

                  <p className="mt-1 text-sm leading-6 text-slate-600 dark:text-slate-300">
                    {complaint.description}
                  </p>
                </div>

                <span
                  className={`shrink-0 rounded-full border px-3 py-1 text-xs font-semibold capitalize ${getStatusStyle(
                    complaint.status
                  )}`}
                >
                  {complaint.status.replace("_", " ")}
                </span>
              </div>

              {/* MEDIA PREVIEW STRIP */}
              {(complaint.beforePhoto?.url || complaint.beforeVideo?.url) && (
                <div className="mt-4 flex flex-wrap items-center gap-3">
                  {complaint.beforePhoto?.url && (
                    <img
                      src={complaint.beforePhoto.url}
                      alt={`${complaint.category} before`}
                      className="h-16 w-24 rounded-lg border border-slate-200 dark:border-slate-700 object-cover"
                    />
                  )}

                  {complaint.beforeVideo?.url && (
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-teal-50 dark:bg-teal-950/50 px-3 py-1 text-xs font-semibold text-teal-700 dark:text-teal-300">
                      <Video size={14} />
                      Citizen video attached
                    </span>
                  )}

                  {complaint.afterVideo?.url && (
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 dark:bg-emerald-950/50 px-3 py-1 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                      <Video size={14} />
                      Resolution video attached
                    </span>
                  )}

                  <Link
                    to={`/issues/${complaint._id}`}
                    className="ml-auto inline-flex items-center gap-1 text-xs font-semibold text-teal-700 dark:text-teal-300 hover:underline"
                  >
                    View full evidence
                    <ArrowUpRight size={14} />
                  </Link>
                </div>
              )}

              {/* REPORTER INFO */}
              <div className="mt-4 rounded-xl bg-slate-50 dark:bg-slate-950 px-4 py-3">
                <p className="text-xs font-medium uppercase tracking-wide text-slate-400">
                  Reporter
                </p>

                <p className="mt-1 text-sm text-slate-700 dark:text-slate-200">
                  {complaint.reporter?.fullName || "Citizen"}
                  {" · "}
                  {complaint.reporter?.phone || "No phone"}
                </p>

                <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                  Department: {complaint.department}
                </p>
              </div>
            </div>

            {/* ACTIONS */}
            {complaint.status !== "resolved" &&
              complaint.status !== "cancelled" && (
                <div className="border-t bg-slate-50 dark:bg-slate-950 px-5 py-4">
                  <div className="flex flex-wrap gap-2">
                    {/* START WORK */}
                    {complaint.status === "submitted" && (
                      <button
                        disabled={busy === complaint._id}
                        onClick={() => update(complaint._id, "in_progress")}
                        className="flex items-center gap-2 rounded-lg bg-teal-800 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-900 dark:hover:bg-teal-700 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        <Play size={15} />
                        {busy === complaint._id ? "Updating..." : "Start work"}
                      </button>
                    )}

                    {/* RESOLVE WITH PHOTO & OPTIONAL SHORT VIDEO */}
                    <button
                      type="button"
                      disabled={busy === complaint._id}
                      onClick={() => openResolveModal(complaint)}
                      className="flex items-center gap-2 rounded-lg border border-emerald-300 dark:border-emerald-700 bg-white dark:bg-slate-900 px-4 py-2 text-sm font-semibold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <Camera size={16} />
                      Resolve with photo / video
                    </button>

                    {/* CANCEL */}
                    <button
                      disabled={busy === complaint._id}
                      onClick={() => update(complaint._id, "cancelled")}
                      className="flex items-center gap-2 rounded-lg border border-red-200 dark:border-red-800 bg-white dark:bg-slate-900 px-4 py-2 text-sm font-semibold text-red-700 dark:text-red-300 hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <XCircle size={16} />
                      Cancel
                    </button>
                  </div>

                  <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">
                    Attach an after photo (required) and an optional short video to mark this complaint as resolved.
                  </p>
                </div>
              )}

            {/* RESOLVED MESSAGE */}
            {complaint.status === "resolved" && (
              <div className="flex items-center gap-2 border-t bg-emerald-50 dark:bg-emerald-950/40 px-5 py-3 text-sm font-medium text-emerald-700 dark:text-emerald-300">
                <CircleCheck size={17} />
                Complaint resolved
              </div>
            )}

            {/* CANCELLED MESSAGE */}
            {complaint.status === "cancelled" && (
              <div className="flex items-center gap-2 border-t bg-red-50 dark:bg-red-950/40 px-5 py-3 text-sm font-medium text-red-700 dark:text-red-300">
                <XCircle size={17} />
                Complaint cancelled
              </div>
            )}
          </div>
        ))}

        {/* EMPTY STATE */}
        {!items.length && (
          <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-12 text-center">
            <p className="font-medium text-slate-700 dark:text-slate-200">
              No complaints found.
            </p>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              Try changing the status filter.
            </p>
          </div>
        )}
      </div>

      {/* RESOLVE COMPLAINT MODAL (AFTER PHOTO + OPTIONAL SHORT VIDEO + NOTE) */}
      {resolving && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl bg-white dark:bg-slate-900 shadow-2xl">
            {/* MODAL HEADER */}
            <div className="flex items-start justify-between gap-4 border-b border-slate-200 dark:border-slate-700 p-5">
              <div>
                <p className="text-xs font-bold tracking-wide text-teal-700 dark:text-teal-300">
                  {resolving.complaintId}
                </p>
                <h2 className="mt-0.5 text-lg font-bold text-slate-900 dark:text-slate-100">
                  Resolve: {resolving.category}
                </h2>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Upload or capture the after photo (required) and optionally add a short video clip (max {MAX_VIDEO_DURATION}s).
                </p>
              </div>

              <button
                type="button"
                onClick={closeResolveModal}
                className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-700"
                aria-label="Close"
              >
                <XCircle size={20} />
              </button>
            </div>

            <div className="space-y-5 p-5">
              {/* AFTER PHOTO (REQUIRED) */}
              <div>
                <label className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  After photo (Required)
                </label>

                {!afterPhotoFile ? (
                  <div className="mt-2 grid gap-2 sm:grid-cols-2">
                    <button
                      type="button"
                      onClick={() => setCaptureMode("photo")}
                      className="flex items-center justify-center gap-2 rounded-xl bg-teal-800 px-3 py-2.5 text-sm font-semibold text-white hover:bg-teal-900"
                    >
                      <Camera size={16} />
                      Capture Photo
                    </button>

                    <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-3 py-2.5 text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800">
                      <Upload size={16} />
                      Upload Photo
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        className="hidden"
                        onChange={handleAfterPhotoUpload}
                      />
                    </label>
                  </div>
                ) : (
                  <div className="mt-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-3">
                    {afterPhotoPreview && (
                      <img
                        src={afterPhotoPreview}
                        alt="Selected after photo"
                        className="max-h-52 w-full rounded-lg object-contain"
                      />
                    )}
                    <div className="mt-2 flex items-center justify-between gap-2">
                      <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                        {afterPhotoFile.name} · {formatFileSize(afterPhotoFile.size)}
                      </p>
                      <button
                        type="button"
                        onClick={() => setAfterPhotoFile(null)}
                        className="flex items-center gap-1.5 rounded-lg border bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800"
                      >
                        <RotateCcw size={13} />
                        Change
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* AFTER SHORT VIDEO (OPTIONAL) */}
              <div>
                <label className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Short video (Optional, max {MAX_VIDEO_DURATION}s / 20 MB)
                </label>

                {!afterVideoFile ? (
                  <div className="mt-2 grid gap-2 sm:grid-cols-2">
                    <button
                      type="button"
                      onClick={() => setCaptureMode("video")}
                      className="flex items-center justify-center gap-2 rounded-xl border border-teal-700 dark:border-teal-500 bg-teal-50 dark:bg-teal-950/40 px-3 py-2.5 text-sm font-semibold text-teal-800 dark:text-teal-200 hover:bg-teal-100 dark:hover:bg-teal-900/50"
                    >
                      <Video size={16} />
                      Record Video
                    </button>

                    <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-3 py-2.5 text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800">
                      <Upload size={16} />
                      Upload Video
                      <input
                        type="file"
                        accept="video/mp4,video/webm,video/quicktime,video/ogg"
                        className="hidden"
                        onChange={handleAfterVideoUpload}
                      />
                    </label>
                  </div>
                ) : (
                  <div className="mt-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-3">
                    {afterVideoPreview && (
                      <video
                        src={afterVideoPreview}
                        controls
                        playsInline
                        className="max-h-52 w-full rounded-lg bg-black object-contain"
                      />
                    )}
                    <div className="mt-2 flex items-center justify-between gap-2">
                      <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                        {afterVideoFile.name} · {formatFileSize(afterVideoFile.size)}
                        {typeof afterVideoDuration === "number"
                          ? ` · ${formatDuration(afterVideoDuration)}`
                          : ""}
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          setAfterVideoFile(null);
                          setAfterVideoDuration(null);
                        }}
                        className="flex items-center gap-1.5 rounded-lg border border-red-200 dark:border-red-800 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-red-700 dark:text-red-300 hover:bg-red-50 dark:hover:bg-red-950/40"
                      >
                        <Trash2 size={13} />
                        Remove
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* RESOLUTION NOTE (OPTIONAL) */}
              <div>
                <label className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Resolution note (Optional)
                </label>
                <textarea
                  value={resolutionNote}
                  onChange={(e) => setResolutionNote(e.target.value)}
                  maxLength={500}
                  rows={3}
                  placeholder="Describe the repair or work completed..."
                  className="mt-2 w-full rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-950 p-3 text-sm outline-none focus:border-teal-600"
                />
                <p className="mt-1 text-right text-xs text-slate-400">
                  {resolutionNote.length}/500
                </p>
              </div>

              {modalError && (
                <div className="rounded-lg bg-red-50 dark:bg-red-950/40 p-3 text-sm text-red-700 dark:text-red-300">
                  {modalError}
                </div>
              )}
            </div>

            {/* MODAL ACTIONS */}
            <div className="flex justify-end gap-3 border-t border-slate-200 dark:border-slate-700 p-5">
              <button
                type="button"
                onClick={closeResolveModal}
                disabled={busy === resolving._id}
                className="rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-4 py-2 text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50"
              >
                Cancel
              </button>

              <button
                type="button"
                onClick={confirmResolve}
                disabled={!afterPhotoFile || busy === resolving._id}
                className="rounded-lg bg-teal-800 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-900 dark:hover:bg-teal-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {busy === resolving._id ? "Uploading & Resolving..." : "Confirm & Resolve"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* REUSABLE CAMERA MODAL FOR ADMIN */}
      <CameraCaptureModal
        open={Boolean(captureMode)}
        mode={captureMode || "photo"}
        title={
          captureMode === "video"
            ? "Record resolution short video"
            : "Capture resolution photo"
        }
        onCapture={handleCameraCapture}
        onClose={() => setCaptureMode(null)}
      />
    </div>
  );
}