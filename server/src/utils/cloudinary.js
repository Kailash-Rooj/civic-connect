let cloudinary = null;
try {
  cloudinary = require("cloudinary").v2;
} catch (_) {
  /* install dependency before media uploads */
}

function configured() {
  return Boolean(
    cloudinary &&
      process.env.CLOUDINARY_CLOUD_NAME &&
      process.env.CLOUDINARY_API_KEY &&
      process.env.CLOUDINARY_API_SECRET
  );
}

function setup() {
  if (!cloudinary) return;
  cloudinary.config({
    cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
    api_key: process.env.CLOUDINARY_API_KEY,
    api_secret: process.env.CLOUDINARY_API_SECRET,
  });
}

function uploadBuffer(buffer, folder, options = {}) {
  const resourceType = options.resourceType || "image";
  return new Promise((resolve, reject) => {
    if (!configured()) return reject(new Error("Cloudinary is not configured"));
    setup();
    const uploadOptions = {
      folder,
      resource_type: resourceType,
    };
    const stream = cloudinary.uploader.upload_stream(
      uploadOptions,
      (error, result) => (error ? reject(error) : resolve(result))
    );
    stream.end(buffer);
  });
}

async function deleteAsset(publicId, resourceType = "image") {
  if (!publicId || !configured()) return;
  setup();
  try {
    await cloudinary.uploader.destroy(publicId, { resource_type: resourceType });
  } catch (_) {
    /* best-effort cleanup */
  }
}

module.exports = { configured, uploadBuffer, deleteAsset };
