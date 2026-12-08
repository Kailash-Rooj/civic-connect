import { useEffect, useState } from "react";
import { Camera, RotateCcw, Trash2, Upload, Video } from "lucide-react";
import { useNavigate } from "react-router-dom";
import MapPicker from "../components/MapPicker";
import CameraCaptureModal from "../components/CameraCaptureModal";
import api from "../lib/api";
import {
  MAX_PHOTO_SIZE,
  MAX_VIDEO_DURATION,
  MAX_VIDEO_SIZE,
  formatDuration,
  formatFileSize,
  validatePhotoFile,
  validateVideoFile,
} from "../lib/mediaValidation";
import { useTranslation } from "react-i18next";

const categories = [
  "Streetlights",
  "Roads & Potholes",
  "Garbage & Waste Management",
  "Water Supply",
  "Public Water Taps",
  "Public Toilets & Sanitation",
  "Trees & Green Spaces",
  "Traffic Signals & Road Signs",
  "Public Transport Infrastructure",
  "Footpaths & Public Infrastructure",
  "Electrical Infrastructure",
  "Drainage & Waterlogging",
  "Other",
];

const categoryKeys = {
  Streetlights: "streetlights",
  "Roads & Potholes": "roads",
  "Garbage & Waste Management": "garbage",
  "Water Supply": "water",
  "Public Water Taps": "taps",
  "Public Toilets & Sanitation": "toilets",
  "Trees & Green Spaces": "trees",
  "Traffic Signals & Road Signs": "traffic",
  "Public Transport Infrastructure": "transport",
  "Footpaths & Public Infrastructure": "footpaths",
  "Electrical Infrastructure": "electrical",
  "Drainage & Waterlogging": "drainage",
  Other: "other",
};

export default function ReportIssue() {
  const nav = useNavigate();
  const { t, i18n } = useTranslation();

  const [category, setCategory] = useState("");
  const [description, setDescription] = useState("");
  const [location, setLocation] = useState(null);

  const [photoFile, setPhotoFile] = useState(null);
  const [photoPreview, setPhotoPreview] = useState("");
  const [photoError, setPhotoError] = useState("");

  const [videoFile, setVideoFile] = useState(null);
  const [videoPreview, setVideoPreview] = useState("");
  const [videoDuration, setVideoDuration] = useState(null);
  const [videoError, setVideoError] = useState("");

  const [captureMode, setCaptureMode] = useState(null); // "photo" | "video" | null

  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  const [duplicate, setDuplicate] = useState(null);
  const [supporting, setSupporting] = useState(false);
  const [supportSuccess, setSupportSuccess] = useState(false);

  // Create and clean up photo preview URL.
  useEffect(() => {
    if (!photoFile) {
      setPhotoPreview("");
      return undefined;
    }

    const url = URL.createObjectURL(photoFile);
    setPhotoPreview(url);

    return () => URL.revokeObjectURL(url);
  }, [photoFile]);

  // Create and clean up video preview URL.
  useEffect(() => {
    if (!videoFile) {
      setVideoPreview("");
      return undefined;
    }

    const url = URL.createObjectURL(videoFile);
    setVideoPreview(url);

    return () => URL.revokeObjectURL(url);
  }, [videoFile]);

  function handlePhotoUpload(e) {
    const selected = e.target.files?.[0];
    e.target.value = "";
    if (!selected) return;

    const check = validatePhotoFile(selected);
    if (!check.ok) {
      setPhotoError(check.error);
      return;
    }

    setPhotoError("");
    setErr("");
    setPhotoFile(selected);
  }

  async function handleVideoUpload(e) {
    const selected = e.target.files?.[0];
    e.target.value = "";
    if (!selected) return;

    const check = await validateVideoFile(selected);
    if (!check.ok) {
      setVideoError(check.error);
      return;
    }

    setVideoError("");
    setErr("");
    setVideoFile(selected);
    setVideoDuration(check.duration);
  }

  function handleCameraCapture(capturedFile, duration) {
    if (captureMode === "photo") {
      setPhotoError("");
      setErr("");
      setPhotoFile(capturedFile);
    } else if (captureMode === "video") {
      setVideoError("");
      setErr("");
      setVideoFile(capturedFile);
      setVideoDuration(duration ?? null);
    }
  }

  async function submit(e) {
    e.preventDefault();

    setErr("");
    setDuplicate(null);
    setSupportSuccess(false);

    if (!category) {
      return setErr(t("errors.category", "Please select a category."));
    }

    if (!description.trim()) {
      return setErr(t("errors.description", "Please describe the issue."));
    }

    if (!location) {
      return setErr(t("errors.location"));
    }

    if (!photoFile) {
      return setErr(t("errors.photo"));
    }

    if (photoFile.size > MAX_PHOTO_SIZE) {
      return setErr("Photo exceeds the 5 MB limit. Please select a smaller image.");
    }

    if (videoFile && videoFile.size > MAX_VIDEO_SIZE) {
      return setErr("Short video exceeds the 20 MB limit. Please select a shorter clip.");
    }

    setBusy(true);

    try {
      const fd = new FormData();

      // Keep backend values in English.
      fd.append("category", category);
      fd.append("description", description.trim());
      fd.append("latitude", location[0]);
      fd.append("longitude", location[1]);
      fd.append("beforePhoto", photoFile);
      if (videoFile) {
        fd.append("beforeVideo", videoFile);
      }

      await api.post("/api/complaints", fd);

      nav("/citizen");
    } catch (e) {
      if (e.response?.status === 409 && e.response.data?.duplicate) {
        setDuplicate(e.response.data.complaint);
      } else {
        setErr(e.response?.data?.message || t("errors.submit"));
      }
    } finally {
      setBusy(false);
    }
  }

  async function supportIssue() {
    if (!duplicate?._id) return;

    setSupporting(true);
    setErr("");

    try {
      const response = await api.post(
        `/api/complaints/${duplicate._id}/support`
      );

      setDuplicate(response.data.complaint);
      setSupportSuccess(true);
    } catch (e) {
      setErr(e.response?.data?.message || "Could not mark you as affected");
    } finally {
      setSupporting(false);
    }
  }

  function viewIssue() {
    if (duplicate?._id) {
      nav(`/issues/${duplicate._id}`);
    }
  }

  function closeDuplicate() {
    setDuplicate(null);
    setSupportSuccess(false);
  }

  return (
    <div className="min-h-screen">
      {/* REPORT PAGE */}
      <div className="mx-auto max-w-3xl px-4 py-10">
        {/* LANGUAGE SELECTOR */}
        <div className="mb-6 flex items-center justify-between gap-4">
          <p className="text-sm font-medium text-slate-500 dark:text-slate-400">
            Choose your language
          </p>

          <select
            value={i18n.resolvedLanguage || i18n.language}
            onChange={(e) => i18n.changeLanguage(e.target.value)}
            className="rounded-lg border bg-white dark:bg-slate-900 px-3 py-2 text-sm outline-none focus:border-teal-600 dark:focus:border-teal-400"
            aria-label="Language"
          >
            <option value="en">English</option>
            <option value="bn">বাংলা</option>
            <option value="hi">हिन्दी</option>
          </select>
        </div>

        {/* TITLE */}
        <h1 className="text-3xl font-bold">{t("report.title")}</h1>
        <p className="mt-2 text-slate-600 dark:text-slate-300">{t("report.help")}</p>

        {/* FORM */}
        <form
          onSubmit={submit}
          className="mt-8 space-y-7 rounded-2xl border bg-white dark:bg-slate-900 p-5 shadow-sm"
        >
          {/* CATEGORY */}
          <div>
            <label className="font-medium">{t("report.category")}</label>

            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              required
              className="mt-2 w-full rounded-lg border border-slate-300 bg-white p-3 text-slate-900
                        dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100"
            >
              <option
                value=""
                className="bg-white text-slate-900 dark:bg-slate-900 dark:text-slate-100"
              >
                {t("report.selectCategory")}
              </option>

              {categories.map((c) => (
                <option
                  key={c}
                  value={c}
                  className="bg-white text-slate-900 dark:bg-slate-900 dark:text-slate-100"
                >
                  {t(`categories.${categoryKeys[c]}`)}
                </option>
              ))}
            </select>
          </div>

          {/* DESCRIPTION */}
          <div>
            <label className="font-medium">{t("report.description")}</label>

            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              maxLength={500}
              required
              rows={5}
              className="mt-2 w-full rounded-lg border p-3"
              placeholder={t("report.descriptionPlaceholder")}
            />

            <p className="mt-1 text-right text-xs text-slate-500 dark:text-slate-400">
              {description.length}/500
            </p>
          </div>

          {/* LOCATION */}
          <div>
            <label className="font-medium">{t("report.location")}</label>
            <p className="mb-2 text-sm text-slate-500 dark:text-slate-400">
              {t("report.locationHelp")}
            </p>

            <MapPicker value={location} onChange={setLocation} />
          </div>

          {/* BEFORE PHOTO - CAMERA OR UPLOAD */}
          <div>
            <label className="font-medium">{t("report.beforePhoto")}</label>

            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              {t("report.photoHelp")}
            </p>

            {!photoFile ? (
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => setCaptureMode("photo")}
                  className="flex items-center justify-center gap-2 rounded-xl bg-teal-800 px-4 py-3 font-semibold text-white hover:bg-teal-900 dark:hover:bg-teal-700"
                >
                  <Camera size={18} />
                  {t("report.openCamera", "Open Camera")}
                </button>

                <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-4 py-3 font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800">
                  <Upload size={18} />
                  {t("report.uploadPhoto", "Upload Photo")}
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={handlePhotoUpload}
                    className="hidden"
                  />
                </label>
              </div>
            ) : (
              <div className="mt-3 rounded-xl bg-slate-50 dark:bg-slate-950 p-3 ring-1 ring-slate-200 dark:ring-slate-700">
                {photoPreview && (
                  <img
                    src={photoPreview}
                    alt="Selected civic issue"
                    className="max-h-64 w-full rounded-lg object-contain"
                  />
                )}

                <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-sm font-medium text-emerald-700 dark:text-emerald-300">
                      Photo ready
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {photoFile.name} · {formatFileSize(photoFile.size)}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => setPhotoFile(null)}
                    className="flex items-center gap-2 rounded-lg border bg-white dark:bg-slate-900 px-3 py-2 text-sm hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    <RotateCcw size={15} />
                    Change photo
                  </button>
                </div>
              </div>
            )}

            {photoError && (
              <p className="mt-2 text-sm text-red-600 dark:text-red-300">
                {photoError}
              </p>
            )}
          </div>

          {/* BEFORE SHORT VIDEO - OPTIONAL (RECORD OR UPLOAD) */}
          <div className="border-t border-slate-200 dark:border-slate-700 pt-6">
            <div className="flex items-center gap-2">
              <Video size={18} className="text-teal-700 dark:text-teal-300" />
              <label className="font-medium">
                {t("report.beforeVideo", "Short video (Optional)")}
              </label>
            </div>

            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              {t(
                "report.videoHelp",
                `Add a short video clip along with the photo (max ${MAX_VIDEO_DURATION} seconds, 20 MB).`
              )}
            </p>

            {!videoFile ? (
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => setCaptureMode("video")}
                  className="flex items-center justify-center gap-2 rounded-xl border border-teal-700 dark:border-teal-500 bg-teal-50 dark:bg-teal-950/40 px-4 py-3 font-semibold text-teal-800 dark:text-teal-200 hover:bg-teal-100 dark:hover:bg-teal-900/50"
                >
                  <Video size={18} />
                  {t("report.recordVideo", "Record Video")}
                </button>

                <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-4 py-3 font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800">
                  <Upload size={18} />
                  {t("report.uploadVideo", "Upload Video")}
                  <input
                    type="file"
                    accept="video/mp4,video/webm,video/quicktime,video/ogg"
                    onChange={handleVideoUpload}
                    className="hidden"
                  />
                </label>
              </div>
            ) : (
              <div className="mt-3 rounded-xl bg-slate-50 dark:bg-slate-950 p-3 ring-1 ring-slate-200 dark:ring-slate-700">
                {videoPreview && (
                  <video
                    src={videoPreview}
                    controls
                    playsInline
                    className="max-h-64 w-full rounded-lg bg-black object-contain"
                  />
                )}

                <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-sm font-medium text-emerald-700 dark:text-emerald-300">
                      Short video ready
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {videoFile.name} · {formatFileSize(videoFile.size)}
                      {typeof videoDuration === "number"
                        ? ` · ${formatDuration(videoDuration)}`
                        : ""}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setVideoFile(null);
                      setVideoDuration(null);
                    }}
                    className="flex items-center gap-2 rounded-lg border border-red-200 dark:border-red-800 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-red-700 dark:text-red-300 hover:bg-red-50 dark:hover:bg-red-950/40"
                  >
                    <Trash2 size={15} />
                    Remove video
                  </button>
                </div>
              </div>
            )}

            {videoError && (
              <p className="mt-2 text-sm text-red-600 dark:text-red-300">
                {videoError}
              </p>
            )}
          </div>

          {/* ERROR */}
          {err && (
            <div className="rounded-lg bg-red-50 dark:bg-red-950/40 p-3 text-sm text-red-700 dark:text-red-300">
              {err}
            </div>
          )}

          {/* SUBMIT */}
          <button
            type="submit"
            disabled={busy}
            className="w-full rounded-xl bg-teal-800 p-3 font-semibold text-white disabled:opacity-60"
          >
            {busy ? t("report.submitting") : t("report.submit")}
          </button>
        </form>
      </div>

      {/* REUSABLE CAMERA MODAL (PHOTO OR SHORT VIDEO) */}
      <CameraCaptureModal
        open={Boolean(captureMode)}
        mode={captureMode || "photo"}
        title={
          captureMode === "video"
            ? "Record short issue video"
            : "Capture civic issue photo"
        }
        onCapture={handleCameraCapture}
        onClose={() => setCaptureMode(null)}
      />

      {/* DUPLICATE MODAL */}
      {duplicate && (
        <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/50 px-4">
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 p-6 shadow-2xl">
            {!supportSuccess ? (
              <>
                <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-amber-100 dark:bg-amber-900/40 text-2xl">
                  ⚠️
                </div>

                <h2 className="mt-4 text-center text-xl font-bold">
                  {t("duplicate.title")}
                </h2>

                <p className="mt-2 text-center text-sm text-slate-600 dark:text-slate-300">
                  {t("duplicate.message")}
                </p>

                <div className="mt-5 rounded-xl bg-slate-50 dark:bg-slate-950 p-4">
                  <p className="text-sm font-semibold text-teal-800 dark:text-teal-300">
                    {duplicate.category
                      ? t(`categories.${categoryKeys[duplicate.category]}`)
                      : ""}
                  </p>

                  <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
                    {duplicate.description}
                  </p>

                  <div className="mt-3 text-xs text-slate-500 dark:text-slate-400">
                    👥 {duplicate.affectedCount || 1} {t("duplicate.affected")}
                  </div>
                </div>

                <p className="mt-4 text-center text-sm font-medium">
                  {t("duplicate.question")}
                </p>

                <div className="mt-5 flex flex-col gap-2">
                  <button
                    type="button"
                    onClick={supportIssue}
                    disabled={supporting}
                    className="w-full rounded-xl bg-teal-800 px-4 py-3 font-semibold text-white disabled:opacity-60"
                  >
                    {supporting
                      ? t("duplicate.supporting")
                      : t("duplicate.support")}
                  </button>

                  <button
                    type="button"
                    onClick={viewIssue}
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-600 px-4 py-3 font-semibold"
                  >
                    {t("duplicate.view")}
                  </button>

                  <button
                    type="button"
                    onClick={closeDuplicate}
                    className="w-full px-4 py-2 text-sm text-slate-500 dark:text-slate-400"
                  >
                    {t("duplicate.close")}
                  </button>
                </div>
              </>
            ) : (
              <>
                <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-green-100 dark:bg-green-900/40 text-2xl">
                  ✓
                </div>

                <h2 className="mt-4 text-center text-xl font-bold">
                  {t("duplicate.successTitle")}
                </h2>

                <p className="mt-2 text-center text-sm text-slate-600 dark:text-slate-300">
                  {t("duplicate.successMessage")}
                </p>

                <div className="mt-5 rounded-xl bg-green-50 dark:bg-green-950/40 p-4 text-center">
                  <p className="text-sm font-semibold text-green-800">
                    👥 {duplicate.affectedCount || 1} {t("duplicate.affected")}
                  </p>
                </div>

                <div className="mt-5 flex flex-col gap-2">
                  <button
                    type="button"
                    onClick={viewIssue}
                    className="w-full rounded-xl bg-teal-800 px-4 py-3 font-semibold text-white"
                  >
                    {t("duplicate.view")}
                  </button>

                  <button
                    type="button"
                    onClick={() => nav("/citizen")}
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-600 px-4 py-3 font-semibold"
                  >
                    {t("duplicate.dashboard")}
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}