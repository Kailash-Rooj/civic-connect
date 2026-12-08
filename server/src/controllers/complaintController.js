const mongoose = require("mongoose");
const { Complaint, CATEGORIES, DEPARTMENTS, DUPLICATE_RADIUS_METERS } = require("../models/Complaint");
const { User } = require("../models/User");
const { isInWestBengal, validCoordinates } = require("../utils/geo");
const { configured, uploadBuffer, deleteAsset } = require("../utils/cloudinary");

const MAX_PHOTO_SIZE = 5 * 1024 * 1024; // 5 MB
const MAX_VIDEO_SIZE = 20 * 1024 * 1024; // 20 MB
const MAX_VIDEO_DURATION_SECONDS = 35; // 30s UI cap + 5s encoding tolerance

function clean(v) { return typeof v === "string" ? v.trim() : ""; }
function publicComplaint(c, viewerId) {
  const obj = c.toObject ? c.toObject() : c;
  return { ...obj, reporter: undefined, isReporter: viewerId ? String(obj.reporter) === String(viewerId) : false, canSupport: viewerId ? String(obj.reporter) !== String(viewerId) && !(obj.affectedUsers || []).some(id => String(id) === String(viewerId)) : false, hasSupported: viewerId ? (obj.affectedUsers || []).some(id => String(id) === String(viewerId)) : false };
}
function publicQuery() { return { status: { $ne: "cancelled" } }; }

function getUploadedFile(req, fieldName) {
  if (req.files && Array.isArray(req.files[fieldName]) && req.files[fieldName][0]) {
    return req.files[fieldName][0];
  }
  if (req.file && req.file.fieldname === fieldName) {
    return req.file;
  }
  return null;
}

async function createComplaint(req, res, next) {
  let uploadedPhoto = null;
  let uploadedVideo = null;
  try {
    const category = clean(req.body.category), description = clean(req.body.description);
    const lat = Number(req.body.latitude), lng = Number(req.body.longitude);
    const beforePhotoFile = getUploadedFile(req, "beforePhoto");
    const beforeVideoFile = getUploadedFile(req, "beforeVideo");

    if (!CATEGORIES.includes(category)) return res.status(400).json({ success: false, message: "Invalid category" });
    if (!description || description.length > 500) return res.status(400).json({ success: false, message: "Description is required and must be at most 500 characters" });
    if (!validCoordinates(lat, lng) || !isInWestBengal(lat, lng)) return res.status(400).json({ success: false, message: "Complaint location must be inside West Bengal" });
    if (!beforePhotoFile && !beforeVideoFile) {
      return res.status(400).json({ success: false, message: "Please capture at least one photo or short video" });
    }
    if (beforePhotoFile && beforePhotoFile.size > MAX_PHOTO_SIZE) {
      return res.status(400).json({ success: false, message: "Before photo must be 5 MB or smaller" });
    }
    if (beforeVideoFile && beforeVideoFile.size > MAX_VIDEO_SIZE) {
      return res.status(400).json({ success: false, message: "Short video must be 20 MB or smaller" });
    }
    if (!configured()) return res.status(503).json({ success: false, message: "Cloudinary is not configured" });

    const radius = DUPLICATE_RADIUS_METERS[category] || 50;
    const existing = await Complaint.findOne({ category, ...publicQuery(), location: { $near: { $geometry: { type: "Point", coordinates: [lng, lat] }, $maxDistance: radius } } }).sort({ createdAt: -1 });
    if (existing) return res.status(409).json({ success: false, duplicate: true, message: "A nearby active issue already exists", complaint: publicComplaint(existing, req.user._id) });

    let beforePhoto = null;
    if (beforePhotoFile) {
      uploadedPhoto = await uploadBuffer(beforePhotoFile.buffer, "civicconnect/before", { resourceType: "image" });
      beforePhoto = {
        url: uploadedPhoto.secure_url,
        publicId: uploadedPhoto.public_id,
        resourceType: "image",
      };
    }

    let beforeVideo = null;
    if (beforeVideoFile) {
      uploadedVideo = await uploadBuffer(beforeVideoFile.buffer, "civicconnect/before_videos", { resourceType: "video" });
      if (typeof uploadedVideo.duration === "number" && uploadedVideo.duration > MAX_VIDEO_DURATION_SECONDS) {
        await deleteAsset(uploadedVideo.public_id, "video");
        if (uploadedPhoto?.public_id) await deleteAsset(uploadedPhoto.public_id, "image");
        return res.status(400).json({ success: false, message: "Short video must be 30 seconds or less" });
      }
      beforeVideo = {
        url: uploadedVideo.secure_url,
        publicId: uploadedVideo.public_id,
        resourceType: "video",
        duration: typeof uploadedVideo.duration === "number" ? Math.round(uploadedVideo.duration) : null,
      };
    }

    const complaintId = `CC-${Date.now().toString(36).toUpperCase()}`;
    const complaint = await Complaint.create({
      complaintId,
      reporter: req.user._id,
      category,
      department: DEPARTMENTS[category],
      description,
      location: { type: "Point", coordinates: [lng, lat] },
      beforePhoto,
      beforeVideo,
      affectedUsers: [req.user._id],
      affectedCount: 1,
    });
    res.status(201).json({ success: true, complaint: publicComplaint(complaint, req.user._id) });
  } catch (err) {
    if (uploadedPhoto?.public_id) await deleteAsset(uploadedPhoto.public_id, "image");
    if (uploadedVideo?.public_id) await deleteAsset(uploadedVideo.public_id, "video");
    next(err);
  }
}

async function listPublic(req, res, next) {
  try {
    const filter = { status: { $in: ["submitted", "in_progress", "resolved"] } };
    if (req.query.category && CATEGORIES.includes(req.query.category)) filter.category = req.query.category;
    if (["submitted", "in_progress", "resolved"].includes(req.query.status)) filter.status = req.query.status;
    const complaints = await Complaint.find(filter).sort({ createdAt: -1 }).limit(100).lean();
    res.json({ success: true, complaints: complaints.map(c => publicComplaint(c, req.user?._id)) });
  } catch (err) { next(err); }
}

async function getOne(req, res, next) {
  try {
    const c = await Complaint.findOne({ _id: req.params.id, ...publicQuery() });
    if (!c) return res.status(404).json({ success: false, message: "Complaint not found" });
    res.json({ success: true, complaint: publicComplaint(c, req.user?._id) });
  } catch (err) { next(err); }
}

async function listMine(req, res, next) {
  try {
    const complaints = await Complaint.find({ reporter: req.user._id, status: { $in: ["submitted", "in_progress"] } }).sort({ createdAt: -1 });
    res.json({ success: true, complaints: complaints.map(c => publicComplaint(c, req.user._id)) });
  } catch (err) { next(err); }
}
async function history(req, res, next) {
  try {
    const complaints = await Complaint.find({ reporter: req.user._id, status: "resolved" }).sort({ resolvedAt: -1 });
    res.json({ success: true, complaints: complaints.map(c => publicComplaint(c, req.user._id)) });
  } catch (err) { next(err); }
}

async function support(req, res, next) {
  try {
    const c = await Complaint.findOne({ _id: req.params.id, status: { $in: ["submitted", "in_progress"] } });
    if (!c) return res.status(404).json({ success: false, message: "Active complaint not found" });
    if (String(c.reporter) === String(req.user._id)) return res.status(400).json({ success: false, message: "You already reported this issue" });
    if (c.affectedUsers.some(id => String(id) === String(req.user._id))) return res.status(409).json({ success: false, message: "You already marked this issue as affected" });
    c.affectedUsers.push(req.user._id); c.affectedCount = c.affectedUsers.length; await c.save();
    res.json({ success: true, complaint: publicComplaint(c, req.user._id) });
  } catch (err) { next(err); }
}

async function cancel(req, res, next) {
  try {
    const c = await Complaint.findOne({ _id: req.params.id, reporter: req.user._id, status: { $in: ["submitted", "in_progress"] } });
    if (!c) return res.status(404).json({ success: false, message: "Active complaint not found" });
    const reason = clean(req.body.reason);
    if (!reason) return res.status(400).json({ success: false, message: "Cancellation reason is required" });
    c.status = "cancelled"; c.cancellationReason = reason; await c.save();
    res.json({ success: true, message: "Complaint cancelled" });
  } catch (err) { next(err); }
}

async function rate(req, res, next) {
  try {
    const c = await Complaint.findOne({ _id: req.params.id, reporter: req.user._id, status: "resolved" });
    if (!c) return res.status(404).json({ success: false, message: "Resolved complaint not found" });
    const stars = Number(req.body.stars), feedback = clean(req.body.feedback);
    if (!Number.isInteger(stars) || stars < 1 || stars > 5) return res.status(400).json({ success: false, message: "Rating must be between 1 and 5" });
    if (feedback.length > 500) return res.status(400).json({ success: false, message: "Feedback must be at most 500 characters" });
    c.rating = { stars, feedback }; await c.save(); res.json({ success: true, complaint: publicComplaint(c, req.user._id) });
  } catch (err) { next(err); }
}
async function deleteRating(req, res, next) {
  try {
    const c = await Complaint.findOne({ _id: req.params.id, reporter: req.user._id, status: "resolved" });
    if (!c) return res.status(404).json({ success: false, message: "Resolved complaint not found" });
    c.rating = null; await c.save(); res.json({ success: true });
  } catch (err) { next(err); }
}

async function adminList(req, res, next) {
  try {
    const filter = {};
    if (["submitted", "in_progress", "resolved", "cancelled"].includes(req.query.status)) filter.status = req.query.status;
    const complaints = await Complaint.find(filter).populate("reporter", "fullName email phone").sort({ createdAt: -1 }).limit(200);
    res.json({ success: true, complaints });
  } catch (err) { next(err); }
}
async function adminUpdate(req, res, next) {
  let uploadedPhoto = null;
  let uploadedVideo = null;
  try {
    const c = await Complaint.findById(req.params.id);
    if (!c) return res.status(404).json({ success: false, message: "Complaint not found" });
    const status = clean(req.body.status);
    if (!["submitted", "in_progress", "resolved", "cancelled"].includes(status)) return res.status(400).json({ success: false, message: "Invalid status" });
    if (status === "resolved") {
      const afterPhotoFile = getUploadedFile(req, "afterPhoto");
      const afterVideoFile = getUploadedFile(req, "afterVideo");

      if (!afterPhotoFile) return res.status(400).json({ success: false, message: "After photo is required before resolving" });
      if (afterPhotoFile.size > MAX_PHOTO_SIZE) return res.status(400).json({ success: false, message: "After photo must be 5 MB or smaller" });
      if (afterVideoFile && afterVideoFile.size > MAX_VIDEO_SIZE) return res.status(400).json({ success: false, message: "Short video must be 20 MB or smaller" });
      if (!configured()) return res.status(503).json({ success: false, message: "Cloudinary is not configured" });

      uploadedPhoto = await uploadBuffer(afterPhotoFile.buffer, "civicconnect/after", { resourceType: "image" });
      let afterVideo = null;

      if (afterVideoFile) {
        uploadedVideo = await uploadBuffer(afterVideoFile.buffer, "civicconnect/after_videos", { resourceType: "video" });
        if (typeof uploadedVideo.duration === "number" && uploadedVideo.duration > MAX_VIDEO_DURATION_SECONDS) {
          await deleteAsset(uploadedVideo.public_id, "video");
          await deleteAsset(uploadedPhoto.public_id, "image");
          return res.status(400).json({ success: false, message: "Short video must be 30 seconds or less" });
        }
        afterVideo = {
          url: uploadedVideo.secure_url,
          publicId: uploadedVideo.public_id,
          resourceType: "video",
          duration: typeof uploadedVideo.duration === "number" ? Math.round(uploadedVideo.duration) : null,
        };
      }

      c.afterPhoto = { url: uploadedPhoto.secure_url, publicId: uploadedPhoto.public_id, resourceType: "image" };
      c.afterVideo = afterVideo;
      c.resolutionNote = clean(req.body.resolutionNote);
      c.resolvedAt = new Date();
    }
    if (status === "cancelled") c.cancellationReason = clean(req.body.reason);
    c.status = status;
    await c.save();
    res.json({ success: true, complaint: c });
  } catch (err) {
    if (uploadedPhoto?.public_id) await deleteAsset(uploadedPhoto.public_id, "image");
    if (uploadedVideo?.public_id) await deleteAsset(uploadedVideo.public_id, "video");
    next(err);
  }
}

module.exports = { createComplaint, listPublic, getOne, listMine, history, support, cancel, rate, deleteRating, adminList, adminUpdate };
