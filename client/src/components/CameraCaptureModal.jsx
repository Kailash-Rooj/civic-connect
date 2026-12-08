import { useEffect, useRef, useState } from "react";
import { Camera, CircleDot, Square, Video, X } from "lucide-react";
import {
  MAX_PHOTO_SIZE,
  MAX_VIDEO_DURATION,
  MAX_VIDEO_SIZE,
  formatDuration,
} from "../lib/mediaValidation";

function pickRecorderMimeType() {
  if (typeof MediaRecorder === "undefined") return "";
  const candidates = [
    "video/webm;codecs=vp9,opus",
    "video/webm;codecs=vp8,opus",
    "video/webm",
    "video/mp4",
  ];
  return candidates.find((type) => MediaRecorder.isTypeSupported(type)) || "";
}

export default function CameraCaptureModal({
  open,
  mode = "photo", // "photo" | "video"
  title,
  onCapture,
  onClose,
}) {
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const recorderRef = useRef(null);
  const chunksRef = useRef([]);
  const timerRef = useRef(null);
  const secondsRef = useRef(0);

  const [error, setError] = useState("");
  const [ready, setReady] = useState(false);
  const [recording, setRecording] = useState(false);
  const [elapsed, setElapsed] = useState(0);

  function stopTracks() {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (recorderRef.current && recorderRef.current.state !== "inactive") {
      try {
        recorderRef.current.onstop = null;
        recorderRef.current.stop();
      } catch (_) {
        /* ignore */
      }
    }
    recorderRef.current = null;
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    setRecording(false);
    setReady(false);
    setElapsed(0);
    secondsRef.current = 0;
  }

  useEffect(() => {
    if (!open) {
      stopTracks();
      return undefined;
    }

    let cancelled = false;
    setError("");
    setReady(false);
    setRecording(false);
    setElapsed(0);
    secondsRef.current = 0;

    async function startCamera() {
      if (!navigator.mediaDevices?.getUserMedia) {
        setError(
          "Camera access requires HTTPS or localhost. You can still upload a file from your device."
        );
        return;
      }

      if (mode === "video" && typeof MediaRecorder === "undefined") {
        setError(
          "Live video recording is not supported in this browser. Please upload a short video from your device instead."
        );
        return;
      }

      try {
        let stream;
        if (mode === "video") {
          try {
            stream = await navigator.mediaDevices.getUserMedia({
              video: { facingMode: { ideal: "environment" } },
              audio: true,
            });
          } catch (_) {
            // Fall back to video-only if microphone permission is denied or missing.
            stream = await navigator.mediaDevices.getUserMedia({
              video: { facingMode: { ideal: "environment" } },
              audio: false,
            });
          }
        } else {
          stream = await navigator.mediaDevices.getUserMedia({
            video: { facingMode: { ideal: "environment" } },
            audio: false,
          });
        }

        if (cancelled) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }

        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => {});
        }
        setReady(true);
      } catch (err) {
        if (cancelled) return;
        if (
          err.name === "NotAllowedError" ||
          err.name === "PermissionDeniedError"
        ) {
          setError(
            "Camera permission was denied. Allow camera access in browser settings or upload from your device."
          );
        } else if (
          err.name === "NotFoundError" ||
          err.name === "DevicesNotFoundError"
        ) {
          setError(
            "No camera was found on this device. Please upload from your device instead."
          );
        } else {
          setError(
            "Unable to open the camera. Check permissions or upload from your device."
          );
        }
      }
    }

    startCamera();

    return () => {
      cancelled = true;
      stopTracks();
    };
  }, [open, mode]);

  if (!open) return null;

  function handleClose() {
    stopTracks();
    onClose?.();
  }

  function handleCapturePhoto() {
    const video = videoRef.current;
    if (!video || !video.videoWidth || !video.videoHeight) {
      setError("The camera is not ready yet. Please wait a moment and try again.");
      return;
    }

    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;

    const context = canvas.getContext("2d");
    if (!context) {
      setError("Could not capture the photo. Please try again.");
      return;
    }

    context.drawImage(video, 0, 0, canvas.width, canvas.height);

    canvas.toBlob(
      (blob) => {
        if (!blob) {
          setError("Could not capture the photo. Please try again.");
          return;
        }

        if (blob.size > MAX_PHOTO_SIZE) {
          setError("Captured photo exceeds the 5 MB limit. Please retake it.");
          return;
        }

        const capturedFile = new File(
          [blob],
          `civicconnect-photo-${Date.now()}.jpg`,
          { type: "image/jpeg" }
        );

        stopTracks();
        onCapture?.(capturedFile);
        onClose?.();
      },
      "image/jpeg",
      0.85
    );
  }

  function handleStartRecording() {
    if (!streamRef.current) {
      setError("The camera is not ready yet.");
      return;
    }

    setError("");
    chunksRef.current = [];
    secondsRef.current = 0;
    setElapsed(0);

    try {
      const mimeType = pickRecorderMimeType();
      const recorder = mimeType
        ? new MediaRecorder(streamRef.current, { mimeType })
        : new MediaRecorder(streamRef.current);

      recorderRef.current = recorder;

      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          chunksRef.current.push(event.data);
        }
      };

      recorder.onstop = () => {
        if (timerRef.current) {
          clearInterval(timerRef.current);
          timerRef.current = null;
        }
        setRecording(false);

        const rawType = recorder.mimeType || mimeType || "video/webm";
        const baseType = rawType.split(";")[0] || "video/webm";
        const ext = baseType.includes("mp4") ? "mp4" : "webm";
        const blob = new Blob(chunksRef.current, { type: baseType });

        if (!blob.size) {
          setError("No video data was recorded. Please try again.");
          return;
        }

        if (blob.size > MAX_VIDEO_SIZE) {
          setError(
            "Recorded video exceeds the 20 MB limit. Please record a shorter clip."
          );
          return;
        }

        const recordedFile = new File(
          [blob],
          `civicconnect-video-${Date.now()}.${ext}`,
          { type: baseType }
        );
        const recordedDuration = Math.max(1, secondsRef.current);

        stopTracks();
        onCapture?.(recordedFile, recordedDuration);
        onClose?.();
      };

      recorder.start(250);
      setRecording(true);

      timerRef.current = setInterval(() => {
        secondsRef.current += 1;
        setElapsed(secondsRef.current);

        if (secondsRef.current >= MAX_VIDEO_DURATION) {
          if (recorderRef.current && recorderRef.current.state === "recording") {
            recorderRef.current.stop();
          }
        }
      }, 1000);
    } catch (_) {
      setError(
        "Unable to start video recording on this browser. Please upload a short video instead."
      );
    }
  }

  function handleStopRecording() {
    if (recorderRef.current && recorderRef.current.state === "recording") {
      recorderRef.current.stop();
    }
  }

  const modalTitle =
    title || (mode === "video" ? "Record short video" : "Capture photo");

  return (
    <div className="fixed inset-0 z-[10000] flex items-center justify-center bg-black/80 p-4">
      <div className="w-full max-w-lg overflow-hidden rounded-2xl bg-white dark:bg-slate-900 shadow-2xl">
        <div className="flex items-center justify-between p-4">
          <div className="flex items-center gap-2">
            {mode === "video" ? (
              <Video size={18} className="text-teal-700 dark:text-teal-300" />
            ) : (
              <Camera size={18} className="text-teal-700 dark:text-teal-300" />
            )}
            <h2 className="font-bold text-slate-900 dark:text-slate-100">
              {modalTitle}
            </h2>
          </div>

          <button
            type="button"
            onClick={handleClose}
            className="rounded-full p-2 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
            aria-label="Close camera"
          >
            <X size={20} />
          </button>
        </div>

        <div className="relative bg-black">
          <video
            ref={videoRef}
            autoPlay
            muted
            playsInline
            className="max-h-[60vh] min-h-[240px] w-full bg-black object-contain"
          />

          {mode === "video" && (
            <div className="absolute left-3 top-3 flex items-center gap-2 rounded-full bg-black/70 px-3 py-1.5 text-xs font-semibold text-white backdrop-blur">
              <span
                className={`h-2.5 w-2.5 rounded-full ${
                  recording ? "animate-pulse bg-red-500" : "bg-slate-400"
                }`}
              />
              <span>
                {formatDuration(elapsed)} / {formatDuration(MAX_VIDEO_DURATION)}
              </span>
            </div>
          )}
        </div>

        {error && (
          <p className="px-4 pt-3 text-sm text-red-600 dark:text-red-300">
            {error}
          </p>
        )}

        <div className="flex gap-3 p-4">
          <button
            type="button"
            onClick={handleClose}
            className="flex-1 rounded-xl border border-slate-300 dark:border-slate-600 px-4 py-3 text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            Cancel
          </button>

          {mode === "photo" ? (
            <button
              type="button"
              onClick={handleCapturePhoto}
              disabled={!ready}
              className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-teal-800 px-4 py-3 text-sm font-semibold text-white hover:bg-teal-900 disabled:opacity-50"
            >
              <Camera size={18} />
              Capture Photo
            </button>
          ) : !recording ? (
            <button
              type="button"
              onClick={handleStartRecording}
              disabled={!ready}
              className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-red-600 px-4 py-3 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-50"
            >
              <CircleDot size={18} />
              Start Recording
            </button>
          ) : (
            <button
              type="button"
              onClick={handleStopRecording}
              className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-slate-900 dark:bg-slate-100 px-4 py-3 text-sm font-semibold text-white dark:text-slate-900 hover:opacity-90"
            >
              <Square size={16} fill="currentColor" />
              Stop & Use Clip
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
