const comments = require("../controllers/commentController");
const express = require("express");
const multer = require("multer");
const { requireAuth, requireRole, optionalAuth } = require("../middleware/auth");
const c = require("../controllers/complaintController");

const router = express.Router();

const IMAGE_MIME_RE = /^image\/(jpeg|png|webp)$/;
const VIDEO_MIME_RE = /^video\/(mp4|webm|quicktime|ogg)$/;
const MAX_VIDEO_SIZE = 20 * 1024 * 1024; // 20 MB

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_VIDEO_SIZE, files: 2 },
  fileFilter: (_req, file, cb) => {
    if (file.fieldname === "beforePhoto" || file.fieldname === "afterPhoto") {
      if (IMAGE_MIME_RE.test(file.mimetype)) return cb(null, true);
      const err = new Error("Photo must be a JPEG, PNG, or WebP image");
      err.status = 400;
      return cb(err);
    }

    if (file.fieldname === "beforeVideo" || file.fieldname === "afterVideo") {
      if (VIDEO_MIME_RE.test(file.mimetype)) return cb(null, true);
      const err = new Error("Video must be an MP4, WebM, MOV, or OGG short video");
      err.status = 400;
      return cb(err);
    }

    const err = new Error("Unexpected upload field");
    err.status = 400;
    return cb(err);
  },
});

const uploadBeforeMedia = upload.fields([
  { name: "beforePhoto", maxCount: 1 },
  { name: "beforeVideo", maxCount: 1 },
]);

const uploadAfterMedia = upload.fields([
  { name: "afterPhoto", maxCount: 1 },
  { name: "afterVideo", maxCount: 1 },
]);

router.get("/", (req, res, next) => c.listPublic(req, res, next));
router.get("/mine", requireAuth, requireRole("citizen"), c.listMine);
router.get("/history", requireAuth, requireRole("citizen"), c.history);
router.post("/", requireAuth, requireRole("citizen"), uploadBeforeMedia, c.createComplaint);
router.post("/:id/support", requireAuth, requireRole("citizen"), c.support);
router.post("/:id/cancel", requireAuth, requireRole("citizen"), c.cancel);
router.post("/:id/rating", requireAuth, requireRole("citizen"), c.rate);
router.delete("/:id/rating", requireAuth, requireRole("citizen"), c.deleteRating);
router.get("/admin/all", requireAuth, requireRole("admin"), c.adminList);
router.patch("/admin/:id", requireAuth, requireRole("admin"), uploadAfterMedia, c.adminUpdate);
router.get("/:id/comments", comments.listComments);
router.post("/:id/comments", requireAuth, requireRole("citizen"), comments.createComment);
router.get("/:id", optionalAuth, c.getOne);

module.exports = router;
